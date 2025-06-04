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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '10');
    
    const parser = await getLogParser();
    const runs = parser.getRecentRuns(limit);
    
    // Convert Map to serializable format
    const serializedRuns = runs.map(run => ({
      ...run,
      steps: Object.fromEntries(run.steps),
      events: run.events.slice(-10) // Limit events for performance
    }));
    
    return Response.json(serializedRuns);
  } catch (error) {
    console.error('Error getting runs:', error);
    return Response.json(
      { error: 'Failed to get runs data' }, 
      { status: 500 }
    );
  }
} 