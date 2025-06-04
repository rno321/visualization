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
  await initializeServices();
  
  if (!logParser || !grafanaClient) {
    return new Response('Service initialization failed', { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get('query') || '{job="app"} |= "RUN:"';
  const batchSize = parseInt(searchParams.get('batchSize') || '10');
  
  // Create a readable stream for Server-Sent Events
  const encoder = new TextEncoder();
  
  const stream = new ReadableStream({
    async start(controller) {
      console.log('🔴 Starting Grafana log stream...');
      
      try {
        // Send initial dashboard data
        const initialData = logParser!.getDashboardData();
        const initEvent = `data: ${JSON.stringify({ 
          type: 'dashboard_data', 
          data: initialData 
        })}\n\n`;
        controller.enqueue(encoder.encode(initEvent));
        
        let logBatch: any[] = [];
        let updatedRuns = new Set<string>();
        
        // Flush batch periodically
        const flushInterval = setInterval(() => {
          if (logBatch.length > 0 || updatedRuns.size > 0) {
            // Send batched log updates
            if (logBatch.length > 0) {
              const logEvent = `data: ${JSON.stringify({ 
                type: 'logs_batch', 
                data: logBatch 
              })}\n\n`;
              controller.enqueue(encoder.encode(logEvent));
              logBatch = [];
            }
            
            // Send batched run updates
            if (updatedRuns.size > 0) {
              const runs = Array.from(updatedRuns).map(runId => {
                const run = logParser!.workflowRuns.get(runId);
                const graph = logParser!.buildWorkflowGraph(runId);
                return { runId, run, graph };
              });
              
              const runEvent = `data: ${JSON.stringify({ 
                type: 'runs_batch', 
                data: runs 
              })}\n\n`;
              controller.enqueue(encoder.encode(runEvent));
              updatedRuns.clear();
            }
            
            // Send updated dashboard data
            const dashboardData = logParser!.getDashboardData();
            const dashboardEvent = `data: ${JSON.stringify({ 
              type: 'dashboard_data', 
              data: dashboardData 
            })}\n\n`;
            controller.enqueue(encoder.encode(dashboardEvent));
          }
        }, 1000); // Flush every second
        
        // Stream logs from Grafana
        for await (const logLine of grafanaClient!.streamLogs(query)) {
          try {
            const logEntry = logParser!.parseLogLine(logLine);
            if (logEntry) {
              const updatedRun = logParser!.processLogEntry(logEntry);
              
              // Add to batch
              logBatch.push(logEntry);
              if (logBatch.length > batchSize) {
                logBatch = logBatch.slice(-batchSize); // Keep only latest
              }
              
              if (updatedRun) {
                updatedRuns.add(updatedRun.id);
              }
            }
          } catch (parseError) {
            console.warn('Failed to parse log line:', logLine, parseError);
          }
        }
        
        clearInterval(flushInterval);
        
      } catch (error) {
        console.error('❌ Grafana streaming error:', error);
        const errorEvent = `data: ${JSON.stringify({ 
          type: 'error', 
          data: { message: 'Stream connection failed', error: error.message } 
        })}\n\n`;
        controller.enqueue(encoder.encode(errorEvent));
      } finally {
        controller.close();
      }
    },
    
    cancel() {
      console.log('🛑 Stream cancelled by client');
      if (grafanaClient) {
        grafanaClient.stop();
      }
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET',
      'Access-Control-Allow-Headers': 'Cache-Control'
    },
  });
} 