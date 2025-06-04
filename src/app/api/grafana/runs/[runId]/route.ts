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

export async function GET(
  request: Request,
  { params }: { params: { runId: string } }
) {
  try {
    const { runId } = params;
    const parser = await getLogParser();
    
    const run = parser.workflowRuns.get(runId);
    if (!run) {
      return Response.json(
        { error: 'Run not found' }, 
        { status: 404 }
      );
    }
    
    const graph = parser.buildWorkflowGraph(runId);
    
    // Convert Map to serializable format
    const serializedRun = {
      ...run,
      steps: Object.fromEntries(run.steps)
    };
    
    return Response.json({
      run: serializedRun,
      graph
    });
  } catch (error) {
    console.error('Error getting run:', error);
    return Response.json(
      { error: 'Failed to get run data' }, 
      { status: 500 }
    );
  }
} 