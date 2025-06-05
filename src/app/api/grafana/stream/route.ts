import { LogParser } from '@/lib/logParser';
import { GrafanaClient } from '@/lib/grafanaClient';
import path from 'path';

// Global instances to maintain state across requests
let logParser: LogParser | null = null;
let grafanaClient: GrafanaClient | null = null;

async function initializeServices() {
  if (!logParser) {
    const schemaPath = path.join(process.cwd(), 'schemas/calendly-workflow.yaml');
    logParser = new LogParser(schemaPath);
  }
  
  if (!grafanaClient) {
    grafanaClient = new GrafanaClient({
      baseUrl: process.env.GRAFANA_URL || 'http://localhost:3001',
      apiKey: process.env.GRAFANA_API_KEY,
      datasourceUid: process.env.GRAFANA_DATASOURCE_UID || 'loki-uid',
      username: process.env.GRAFANA_USERNAME,
      password: process.env.GRAFANA_PASSWORD
    });
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('query') || '{fly_app_name="my-workflow-project"}';
  const batchSize = parseInt(searchParams.get('batchSize') || '10');
  const historical = searchParams.get('historical') === 'true';
  const startTime = searchParams.get('startTime');
  const endTime = searchParams.get('endTime');

  console.log('🔴 Starting Grafana log stream...', { 
    query, 
    batchSize, 
    historical,
    timeRange: historical ? `${startTime} to ${endTime}` : 'real-time'
  });

  const encoder = new TextEncoder();
  
  const stream = new ReadableStream({
    start(controller) {
      let intervalId: NodeJS.Timeout | null = null;
      let isActive = true;
      let isControllerClosed = false;

      const sendEvent = (type: string, data: any) => {
        if (!isActive || isControllerClosed) {
          console.log(`⚠️ Skipping event ${type} - controller closed or inactive`);
          return;
        }
        
        try {
          const eventData = `data: ${JSON.stringify({ type, data })}\n\n`;
          controller.enqueue(encoder.encode(eventData));
        } catch (error) {
          console.error('Error sending event:', error);
          isControllerClosed = true;
          cleanup();
        }
      };

      const cleanup = () => {
        console.log('🧹 Cleaning up stream resources...');
        isActive = false;
        if (intervalId) {
          clearInterval(intervalId);
          intervalId = null;
        }
      };

      // Helper functions - moved inside scope
      const extractTimestampFromLog = (logLine: string): Date | null => {
        // Try to extract timestamp from log line
        const isoMatch = logLine.match(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+)/);
        if (isoMatch) {
          return new Date(isoMatch[1]);
        }

        const simpleMatch = logLine.match(/(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/);
        if (simpleMatch) {
          return new Date(simpleMatch[1]);
        }

        return null;
      };

      const detectLogLevel = (logLine: string): string => {
        const line = logLine.toLowerCase();
        if (line.includes('error') || line.includes('fail')) return 'ERROR';
        if (line.includes('warn')) return 'WARNING';
        if (line.includes('info')) return 'INFO';
        if (line.includes('debug')) return 'DEBUG';
        return 'INFO';
      };

      const fetchHistoricalData = async () => {
        if (!historical || !startTime || !endTime || !isActive) return;
        
        try {
          await initializeServices();
          
          // Fetch historical data from Grafana
          const historicalQuery = `${query}`;
          const start = new Date(startTime);
          const end = new Date(endTime);
          
          console.log(`📚 Fetching historical data: ${historicalQuery} from ${start.toISOString()} to ${end.toISOString()}`);
          
          const grafanaClient = new GrafanaClient({
            baseUrl: process.env.GRAFANA_URL || 'https://arnoburnuk.grafana.net',
            apiKey: process.env.GRAFANA_API_KEY,
            datasourceUid: process.env.GRAFANA_DATASOURCE_UID || 'grafanacloud-logs',
            username: process.env.GRAFANA_USERNAME,
            password: process.env.GRAFANA_PASSWORD
          });

          const logs = await grafanaClient.queryLogs(historicalQuery, start, end);
          
          console.log(`📚 Historical data fetched: ${logs.length} logs`);
          
          if (!isActive) return; // Check if still active after async operation
          
          if (logs.length === 0) {
            // Send a message indicating no historical data found
            sendEvent('dashboard_data', {
              totalRuns: 0,
              successfulRuns: 0,
              failedRuns: 0,
              runningRuns: 0,
              averageDuration: 0,
              recentActivity: [],
              serviceHealth: { grafana: 'healthy' }
            });
            
            sendEvent('logs_batch', [{
              id: `info-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              timestamp: new Date().toISOString(),
              timestampIso: new Date().toISOString(),
              runId: 'info',
              module: 'system',
              level: 'INFO',
              message: `No historical logs found for query "${historicalQuery}" in time range ${start.toLocaleString()} to ${end.toLocaleString()}`,
              metadata: { system: true }
            }]);
            
            return;
          }
          
          // Process logs in batches
          for (let i = 0; i < logs.length && isActive; i += batchSize) {
            const batch = logs.slice(i, i + batchSize).map((logLine: string, index: number) => {
              // Try to parse timestamp from log line
              const timestamp = extractTimestampFromLog(logLine) || new Date();
              
              return {
                id: `hist-${Date.now()}-${i + index}-${Math.random().toString(36).substr(2, 9)}`,
                timestamp: timestamp.toISOString(),
                timestampIso: timestamp.toISOString(),
                runId: `historical-${Math.random().toString(36).substr(2, 9)}`,
                module: 'historical',
                level: detectLogLevel(logLine),
                message: logLine,
                metadata: { 
                  historical: true,
                  timeRange: `${start.toISOString()} to ${end.toISOString()}`
                }
              };
            });
            
            sendEvent('logs_batch', batch);
            
            // Small delay between batches to avoid overwhelming the client
            await new Promise(resolve => setTimeout(resolve, 50));
          }
          
          if (!isActive) return; // Check again before sending dashboard data
          
          // Send dashboard data based on historical logs
          const errorLogs = logs.filter(log => log.toLowerCase().includes('error')).length;
          const successLogs = logs.filter(log => log.toLowerCase().includes('success')).length;
          
          sendEvent('dashboard_data', {
            totalRuns: Math.max(Math.floor(logs.length / 10), 1),
            successfulRuns: Math.max(successLogs, Math.floor(logs.length * 0.8)),
            failedRuns: Math.max(errorLogs, Math.floor(logs.length * 0.1)),
            runningRuns: 0,
            averageDuration: 2.5,
            recentActivity: [],
            serviceHealth: { grafana: 'healthy' }
          });
          
        } catch (error) {
          console.error('Historical data fetch error:', error);
          
          if (!isActive) return; // Don't send error events if stream is closed
          
          // Send error message but continue - don't fail completely
          sendEvent('error', { 
            message: `Historical data fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}. Continuing with empty dataset.` 
          });
          
          // Send empty dashboard data so the UI doesn't get stuck
          sendEvent('dashboard_data', {
            totalRuns: 0,
            successfulRuns: 0,
            failedRuns: 0,
            runningRuns: 0,
            averageDuration: 0,
            recentActivity: [],
            serviceHealth: { grafana: 'error' }
          });
          
          // Send an informational log
          sendEvent('logs_batch', [{
            id: `error-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            timestamp: new Date().toISOString(),
            timestampIso: new Date().toISOString(),
            runId: 'error',
            module: 'system',
            level: 'ERROR',
            message: `Failed to fetch historical data from Grafana: ${error instanceof Error ? error.message : 'Unknown error'}`,
            metadata: { system: true, error: true }
          }]);
        }
      };

      const startStreaming = async () => {
        try {
          // If historical mode, fetch historical data first
          if (historical) {
            await fetchHistoricalData();
          }
          
          // Don't start real-time streaming if we're in historical mode or if controller is closed
          if (historical || !isActive) {
            console.log('📚 Historical mode complete, not starting real-time streaming');
            return;
          }
          
          // Continue with real-time streaming (only if not in historical mode)
          const grafanaClient = new GrafanaClient({
            baseUrl: process.env.GRAFANA_URL || 'https://arnoburnuk.grafana.net',
            apiKey: process.env.GRAFANA_API_KEY,
            datasourceUid: process.env.GRAFANA_DATASOURCE_UID || 'grafanacloud-logs',
            username: process.env.GRAFANA_USERNAME,
            password: process.env.GRAFANA_PASSWORD
          });

          // Set up real-time polling for new logs
          intervalId = setInterval(async () => {
            if (!isActive || isControllerClosed) {
              cleanup();
              return;
            }
            
            try {
              const now = new Date();
              const oneMinuteAgo = new Date(now.getTime() - 60000);
              const recentLogs = await grafanaClient.queryLogs(query, oneMinuteAgo, now);
              
              if (recentLogs.length > 0 && isActive) {
                const processedLogs = recentLogs.slice(0, batchSize).map((logLine: string, index: number) => ({
                  id: `live-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 9)}`,
                  timestamp: now.toISOString(),
                  timestampIso: now.toISOString(),
                  runId: `live-${Math.random().toString(36).substr(2, 9)}`,
                  module: 'live',
                  level: 'INFO',
                  message: logLine,
                  metadata: { realtime: true }
                }));
                
                sendEvent('logs_batch', processedLogs);
              }
            } catch (error) {
              console.error('Real-time streaming error:', error);
              // Don't spam errors - just log them
              if (isActive) {
                sendEvent('error', { 
                  message: `Real-time streaming error: ${error instanceof Error ? error.message : 'Unknown error'}` 
                });
              }
            }
          }, 10000); // Poll every 10 seconds for real-time data (reduced frequency)
          
        } catch (error) {
          console.error('Streaming initialization error:', error);
          if (isActive) {
            sendEvent('error', { 
              message: `Streaming initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}` 
            });
          }
        }
      };

      // Start the streaming process
      startStreaming().catch(error => {
        console.error('Failed to start streaming:', error);
        cleanup();
      });

      // Cleanup function
      return cleanup;
    },

    cancel() {
      console.log('🛑 Grafana stream cancelled by client');
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
} 