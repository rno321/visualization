import { GrafanaClient } from '@/lib/grafanaClient';
import { LogParser } from '@/lib/logParser';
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
      baseUrl: process.env.GRAFANA_URL || 'https://arnoburnuk.grafana.net',
      apiKey: process.env.GRAFANA_API_KEY,
      datasourceUid: process.env.GRAFANA_DATASOURCE_UID || 'grafanacloud-logs',
      username: process.env.GRAFANA_USERNAME,
      password: process.env.GRAFANA_PASSWORD
    });
  }
}

export async function GET(request: Request) {
  await initializeServices();
  
  if (!grafanaClient) {
    return Response.json(
      { error: 'Service initialization failed' }, 
      { status: 500 }
    );
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get('query');
  const discover = searchParams.get('discover') === 'true';

  try {
    if (discover) {
      // Try to discover available labels and data - using correct filters only
      const discoveryQueries = [
        '{fly_app_name="my-workflow-project"}', // User's specific app (main query)
        '{fly_app_name=~".+"}', // All fly apps
        '{fly_app_name="my-workflow-project"} |= "RUN:"', // User's workflow runs
        '{fly_app_name="my-workflow-project"} |= "ERROR"', // Errors
        '{fly_app_name="my-workflow-project"} |= "INFO"', // Info logs
        '{fly_app_name="my-workflow-project"} |= "DEBUG"', // Debug logs
      ];

      const results = [];
      
      for (const testQuery of discoveryQueries) {
        try {
          console.log(`Testing query: ${testQuery}`);
          const logs = await grafanaClient.queryLogs(testQuery);
          results.push({
            query: testQuery,
            success: true,
            logCount: logs.length,
            sampleLogs: logs.slice(0, 3) // First 3 logs as samples
          });
          
          // If we find data, continue to try all queries to see what's available
        } catch (error) {
          results.push({
            query: testQuery,
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }

      return Response.json({ discovery: results });
    }

    if (!query) {
      return new Response('Query parameter required. Try ?discover=true to see available data', { status: 400 });
    }

    const startTime = searchParams.get('startTime');
    const endTime = searchParams.get('endTime');
    const processLogs = searchParams.get('processLogs') === 'true';
    
    const start = startTime ? new Date(startTime) : undefined;
    const end = endTime ? new Date(endTime) : undefined;
    
    console.log(`🔍 Querying Grafana logs: ${query}`);
    
    const logs = await grafanaClient.queryLogs(query, start, end);
    
    if (processLogs && logParser) {
      const processedLogs: any[] = [];
      const updatedRuns = new Map<string, any>();
      
      for (const logLine of logs) {
        const logEntry = logParser.parseLogLine(logLine);
        if (logEntry) {
          processedLogs.push(logEntry);
          const updatedRun = logParser.processLogEntry(logEntry);
          if (updatedRun) {
            updatedRuns.set(updatedRun.id, updatedRun);
          }
        }
      }
      
      const dashboardData = logParser.getDashboardData();
      
      return Response.json({
        query,
        logCount: logs.length,
        processedLogCount: processedLogs.length,
        logs: processedLogs,
        dashboardData,
        updatedRuns: Array.from(updatedRuns.values())
      });
    }
    
    return Response.json({
      query,
      logCount: logs.length,
      logs: logs.slice(0, 50) // Return first 50 logs
    });

  } catch (error) {
    console.error('Query error:', error);
    return Response.json({
      error: error instanceof Error ? error.message : 'Query failed',
      details: error instanceof Error ? error.stack : undefined
    }, { status: 500 });
  }
}

export async function POST(request: Request) {
  await initializeServices();
  
  if (!grafanaClient || !logParser) {
    return Response.json(
      { error: 'Service initialization failed' }, 
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const { query, startTime, endTime, processLogs = true } = body;
    
    if (!query) {
      return Response.json(
        { error: 'Query parameter is required' }, 
        { status: 400 }
      );
    }
    
    const start = startTime ? new Date(startTime) : undefined;
    const end = endTime ? new Date(endTime) : undefined;
    
    console.log(`🔍 POST Querying Grafana logs: ${query}`);
    
    const logs = await grafanaClient.queryLogs(query, start, end);
    
    if (processLogs) {
      // Clear existing data and reprocess
      logParser.workflowRuns.clear();
      logParser.stats = {
        totalRuns: 0,
        successfulRuns: 0,
        failedRuns: 0,
        runningRuns: 0,
        averageDuration: 0
      };
      
      const processedLogs = [];
      const updatedRuns = new Map();
      
      for (const logLine of logs) {
        const logEntry = logParser.parseLogLine(logLine);
        if (logEntry) {
          processedLogs.push(logEntry);
          const updatedRun = logParser.processLogEntry(logEntry);
          if (updatedRun) {
            updatedRuns.set(updatedRun.id, updatedRun);
          }
        }
      }
      
      const dashboardData = logParser.getDashboardData();
      
      return Response.json({
        logs: processedLogs,
        runs: Array.from(updatedRuns.values()).map(run => ({
          ...run,
          steps: Object.fromEntries(run.steps)
        })),
        dashboard: dashboardData,
        totalLogs: logs.length,
        processedLogs: processedLogs.length,
        message: 'Logs reprocessed successfully'
      });
    } else {
      return Response.json({
        logs,
        totalLogs: logs.length
      });
    }
    
  } catch (error) {
    console.error('❌ Error in POST query:', error);
    return Response.json(
      { error: 'Failed to query logs', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
} 