import { promises as fs } from 'fs';
import path from 'path';
import yaml from 'js-yaml';

export interface LogEntry {
  timestamp: string;
  timestampIso: string;
  runId?: string;
  stepNumber?: string;
  module: string;
  level: string;
  message: string;
  metadata?: any;
}

export interface WorkflowRun {
  id: string;
  type: string;
  status: 'running' | 'success' | 'error' | 'warning';
  startTime: string;
  endTime?: string;
  duration?: number;
  steps: Map<string, any>;
  events: LogEntry[];
  metadata: any;
}

export interface DashboardData {
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  runningRuns: number;
  averageDuration: number;
  recentActivity: LogEntry[];
  serviceHealth: Record<string, any>;
}

export class LogParser {
  private schema: any;
  public workflowRuns: Map<string, WorkflowRun> = new Map();
  public stats = {
    totalRuns: 0,
    successfulRuns: 0,
    failedRuns: 0,
    runningRuns: 0,
    averageDuration: 0
  };

  constructor(schemaPath?: string) {
    if (schemaPath) {
      this.loadSchema(schemaPath);
    }
  }

  private async loadSchema(schemaPath: string) {
    try {
      const schemaContent = await fs.readFile(schemaPath, 'utf8');
      this.schema = yaml.load(schemaContent);
      console.log(`✅ Loaded schema: ${this.schema.metadata?.name}`);
    } catch (error) {
      console.error('❌ Failed to load schema:', error);
      throw error;
    }
  }

  getWorkflowSchema() {
    return this.schema;
  }

  parseLogLine(line: string): LogEntry | null {
    if (!line.trim()) return null;

    const patterns = this.schema?.log_parsing?.patterns;
    if (!patterns) return null;

    // Try structured pattern first
    if (patterns.structured) {
      const match = line.match(new RegExp(patterns.structured.regex));
      if (match) {
        const groups = patterns.structured.groups;
        return {
          timestamp: match[groups.timestamp_simple],
          timestampIso: match[groups.timestamp_iso],
          runId: match[groups.run_id],
          stepNumber: match[groups.step_number],
          module: match[groups.module],
          level: match[groups.level],
          message: match[groups.message]
        };
      }
    }

    // Try simple pattern fallback
    if (patterns.simple) {
      const match = line.match(new RegExp(patterns.simple.regex));
      if (match) {
        const groups = patterns.simple.groups;
        return {
          timestamp: match[groups.timestamp_simple],
          timestampIso: match[groups.timestamp_iso],
          module: match[groups.module],
          level: match[groups.level],
          message: match[groups.message]
        };
      }
    }

    return null;
  }

  processLogEntry(logEntry: LogEntry): WorkflowRun | null {
    if (!logEntry.runId) return null;

    let run = this.workflowRuns.get(logEntry.runId);
    
    if (!run) {
      // Create new run
      run = {
        id: logEntry.runId,
        type: this.extractRunType(logEntry.runId),
        status: 'running',
        startTime: logEntry.timestampIso,
        steps: new Map(),
        events: [],
        metadata: {}
      };
      this.workflowRuns.set(logEntry.runId, run);
      this.stats.totalRuns++;
      this.stats.runningRuns++;
    }

    // Add event to run
    run.events.push(logEntry);

    // Process step types
    this.processStepTypes(logEntry, run);

    // Extract metadata
    this.extractMetadata(logEntry, run);

    // Update run status
    this.updateRunStatus(logEntry, run);

    return run;
  }

  private extractRunType(runId: string): string {
    const mappings = this.schema?.workflow_settings?.run_type_extraction?.mappings;
    if (!mappings) return 'Workflow Run';

    for (const [pattern, type] of Object.entries(mappings)) {
      if (pattern !== 'default' && runId.includes(pattern)) {
        return type as string;
      }
    }
    return mappings.default || 'Workflow Run';
  }

  private processStepTypes(logEntry: LogEntry, run: WorkflowRun) {
    const stepTypes = this.schema?.step_types;
    if (!stepTypes) return;

    for (const [stepType, config] of Object.entries(stepTypes)) {
      const stepConfig = config as any;
      for (const pattern of stepConfig.patterns || []) {
        if (logEntry.message.includes(pattern)) {
          this.handleStepAction(stepConfig.action, logEntry, run, stepConfig);
          break;
        }
      }
    }
  }

  private handleStepAction(action: string, logEntry: LogEntry, run: WorkflowRun, config: any) {
    switch (action) {
      case 'workflow_start':
        run.status = 'running';
        break;
      case 'workflow_end':
        run.status = logEntry.message.includes('✅ SUCCESS') ? 'success' : 'error';
        run.endTime = logEntry.timestampIso;
        if (run.startTime) {
          run.duration = this.calculateDuration(run.startTime, run.endTime);
        }
        this.updateStats(run);
        break;
      case 'step_start':
      case 'step_end':
        // Handle step tracking
        break;
    }
  }

  private extractMetadata(logEntry: LogEntry, run: WorkflowRun) {
    const extraction = this.schema?.metadata_extraction;
    if (!extraction) return;

    // Extract event ID
    if (extraction.event_id) {
      const match = logEntry.message.match(new RegExp(extraction.event_id.pattern));
      if (match) {
        run.metadata.event_id = match[1];
      }
    }

    // Extract JSON metadata
    if (extraction.json_metadata) {
      const match = logEntry.message.match(new RegExp(extraction.json_metadata.pattern));
      if (match) {
        try {
          const jsonData = JSON.parse(match[0]);
          run.metadata = { ...run.metadata, ...jsonData };
        } catch (e) {
          // Ignore invalid JSON
        }
      }
    }
  }

  private updateRunStatus(logEntry: LogEntry, run: WorkflowRun) {
    if (logEntry.level === 'ERROR') {
      run.status = 'error';
      this.updateStats(run);
    } else if (logEntry.level === 'WARNING') {
      run.status = 'warning';
    }
  }

  private updateStats(run: WorkflowRun) {
    if (run.status === 'success') {
      this.stats.successfulRuns++;
      this.stats.runningRuns--;
    } else if (run.status === 'error') {
      this.stats.failedRuns++;
      this.stats.runningRuns--;
    }

    // Update average duration
    const completedRuns = this.stats.successfulRuns + this.stats.failedRuns;
    if (completedRuns > 0) {
      const totalDuration = Array.from(this.workflowRuns.values())
        .filter(r => r.duration)
        .reduce((sum, r) => sum + (r.duration || 0), 0);
      this.stats.averageDuration = totalDuration / completedRuns;
    }
  }

  private calculateDuration(startTime: string, endTime: string): number {
    const start = new Date(startTime).getTime();
    const end = new Date(endTime).getTime();
    return (end - start) / 1000; // seconds
  }

  getDashboardData(): DashboardData {
    const recentActivity = Array.from(this.workflowRuns.values())
      .flatMap(run => run.events)
      .sort((a, b) => new Date(b.timestampIso).getTime() - new Date(a.timestampIso).getTime())
      .slice(0, 20);

    return {
      totalRuns: this.stats.totalRuns,
      successfulRuns: this.stats.successfulRuns,
      failedRuns: this.stats.failedRuns,
      runningRuns: this.stats.runningRuns,
      averageDuration: this.stats.averageDuration,
      recentActivity,
      serviceHealth: this.calculateServiceHealth()
    };
  }

  private calculateServiceHealth(): Record<string, any> {
    const services = this.schema?.services || {};
    const health: Record<string, any> = {};

    for (const [serviceId, config] of Object.entries(services)) {
      const serviceConfig = config as any;
      health[serviceId] = {
        name: serviceConfig.name,
        icon: serviceConfig.icon,
        status: 'healthy', // TODO: implement health calculation
        lastSeen: new Date().toISOString()
      };
    }

    return health;
  }

  getRecentRuns(limit: number = 10): WorkflowRun[] {
    return Array.from(this.workflowRuns.values())
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
      .slice(0, limit);
  }

  buildWorkflowGraph(runId: string): any {
    const run = this.workflowRuns.get(runId);
    if (!run) return null;

    // TODO: Implement graph building logic
    return {
      nodes: [],
      edges: [],
      runId
    };
  }
} 