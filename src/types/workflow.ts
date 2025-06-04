export interface LogEntry {
  id: string;
  timestamp: string;
  runId: string;
  step: number;
  module: string;
  level: 'INFO' | 'DEBUG' | 'WARNING' | 'ERROR';
  message: string;
  rawMessage: string;
  eventId?: string;
  metadata?: Record<string, any>;
}

export interface WorkflowStep {
  id: string;
  name: string;
  module: string;
  status: 'pending' | 'running' | 'success' | 'error' | 'warning';
  startTime?: string;
  endTime?: string;
  duration?: number;
  logs: LogEntry[];
  metadata?: Record<string, any>;
  eventId?: string;
}

export interface WorkflowRun {
  id: string;
  type: string;
  status: 'running' | 'success' | 'error';
  startTime: string;
  endTime?: string;
  duration?: number;
  steps: WorkflowStep[];
  eventCount?: number;
}

export interface FlowNode {
  id: string;
  type: 'step' | 'event' | 'condition' | 'start' | 'end';
  position: { x: number; y: number };
  data: {
    label: string;
    step?: WorkflowStep;
    status: 'pending' | 'running' | 'success' | 'error' | 'warning';
    module: string;
    duration?: number;
    logs?: LogEntry[];
    metadata?: Record<string, any>;
    eventId?: string;
  };
  style?: Record<string, any>;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  type?: string;
  animated?: boolean;
  style?: Record<string, any>;
  label?: string;
  data?: {
    dataFlow?: any;
    success?: boolean;
  };
}

export interface WorkflowGraph {
  run: WorkflowRun;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface LogStreamEvent {
  type: 'new_log' | 'run_start' | 'run_end' | 'step_start' | 'step_end';
  data: LogEntry | WorkflowRun | WorkflowStep;
}

export interface WorkflowStats {
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  averageDuration: number;
  totalEvents: number;
  errorRate: number;
  lastRunTime?: string;
}

export interface ServiceStatus {
  calendly: 'healthy' | 'warning' | 'error';
  ai: 'healthy' | 'warning' | 'error';
  email: 'healthy' | 'warning' | 'error';
}

export interface DashboardData {
  currentRun?: WorkflowRun;
  recentRuns: WorkflowRun[];
  stats: WorkflowStats;
  serviceStatus: ServiceStatus;
  recentLogs: LogEntry[];
} 