import { GrafanaClient } from '@/lib/grafanaClient';
import { LogParser } from '@/lib/logParser';
import path from 'path';

// Global instances to maintain state
let grafanaClient: GrafanaClient | null = null;
let logParser: LogParser | null = null;

async function initializeServices() {
  if (!grafanaClient) {
    grafanaClient = new GrafanaClient({
      baseUrl: process.env.GRAFANA_URL || 'http://localhost:3001',
      apiKey: process.env.GRAFANA_API_KEY,
      datasourceUid: process.env.GRAFANA_DATASOURCE_UID || 'loki-uid',
      username: process.env.GRAFANA_USERNAME,
      password: process.env.GRAFANA_PASSWORD
    });
  }
  
  if (!logParser) {
    const schemaPath = path.join(process.cwd(), 'schemas/calendly-workflow.yaml');
    logParser = new LogParser(schemaPath);
  }
}

export async function GET(request: Request) {
  await initializeServices();
  
  if (!grafanaClient || !logParser) {
    return Response.json(
      { error: 'Service initialization failed' }, 
      { status: 500 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('query') || '{job="app"} |= "RUN:"';
    const startTime = searchParams.get('startTime');
    const endTime = searchParams.get('endTime');
    const processLogs = searchParams.get('processLogs') === 'true';
    
    // Parse time parameters
    const start = startTime ? new Date(startTime) : undefined;
    const end = endTime ? new Date(endTime) : undefined;
    
    console.log(`🔍 Querying Grafana logs: ${query}`);
    
    const logs = await grafanaClient.queryLogs(query, start, end);
    
    if (processLogs) {
      // Process logs through parser and return structured data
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
        processedLogs: processedLogs.length
      });
    } else {
      // Return raw logs
      return Response.json({
        logs,
        totalLogs: logs.length
      });
    }
    
  } catch (error) {
    console.error('❌ Error querying Grafana:', error);
    return Response.json(
      { error: 'Failed to query logs', details: error.message }, 
      { status: 500 }
    );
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
      { error: 'Failed to query logs', details: error.message }, 
      { status: 500 }
    );
  }
} 