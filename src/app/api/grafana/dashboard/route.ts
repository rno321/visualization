import { LogParser } from '@/lib/logParser';
import path from 'path';

// Global instance to maintain state
let logParser: LogParser | null = null;

async function getLogParser() {
  if (!logParser) {
    const schemaPath = path.join(process.cwd(), 'schemas/calendly-workflow.yaml');
    logParser = new LogParser(schemaPath);
  }
  return logParser;
}

export async function GET() {
  try {
    const parser = await getLogParser();
    const dashboardData = parser.getDashboardData();
    
    return Response.json(dashboardData);
  } catch (error) {
    console.error('Error getting dashboard data:', error);
    return Response.json(
      { error: 'Failed to get dashboard data' }, 
      { status: 500 }
    );
  }
} 