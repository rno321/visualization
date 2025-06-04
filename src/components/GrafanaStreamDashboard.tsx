'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';

interface LogEntry {
  timestamp: string;
  timestampIso: string;
  runId?: string;
  stepNumber?: string;
  module: string;
  level: string;
  message: string;
  metadata?: any;
}

interface WorkflowRun {
  id: string;
  type: string;
  status: 'running' | 'success' | 'error' | 'warning';
  startTime: string;
  endTime?: string;
  duration?: number;
  steps: any;
  events: LogEntry[];
  metadata: any;
}

interface DashboardData {
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  runningRuns: number;
  averageDuration: number;
  recentActivity: LogEntry[];
  serviceHealth: Record<string, any>;
}

interface StreamEvent {
  type: 'dashboard_data' | 'logs_batch' | 'runs_batch' | 'error';
  data: any;
}

interface GrafanaStreamDashboardProps {
  grafanaQuery?: string;
  batchSize?: number;
  autoStart?: boolean;
}

export default function GrafanaStreamDashboard({ 
  grafanaQuery = '{job="app"} |= "RUN:"',
  batchSize = 10,
  autoStart = true
}: GrafanaStreamDashboardProps) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [recentLogs, setRecentLogs] = useState<LogEntry[]>([]);
  const [workflowRuns, setWorkflowRuns] = useState<WorkflowRun[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  
  const eventSourceRef = useRef<EventSource | null>(null);
  const [customQuery, setCustomQuery] = useState(grafanaQuery);
  const [discoveryData, setDiscoveryData] = useState<any>(null);
  const [isDiscovering, setIsDiscovering] = useState(false);

  const startStreaming = useCallback(() => {
    if (isStreaming) return;
    
    setIsStreaming(true);
    setConnectionStatus('connecting');
    setError(null);
    
    const queryParams = new URLSearchParams({
      query: customQuery,
      batchSize: batchSize.toString()
    });
    
    const eventSource = new EventSource(`/api/grafana/stream?${queryParams}`);
    eventSourceRef.current = eventSource;
    
    eventSource.onopen = () => {
      setConnectionStatus('connected');
      console.log('✅ Connected to Grafana stream');
    };
    
    eventSource.onmessage = (event) => {
      try {
        const streamEvent: StreamEvent = JSON.parse(event.data);
        handleStreamEvent(streamEvent);
      } catch (err) {
        console.error('Failed to parse stream event:', err);
      }
    };
    
    eventSource.onerror = () => {
      setConnectionStatus('error');
      setError('Stream connection failed');
      stopStreaming();
    };
  }, [customQuery, batchSize, isStreaming]);

  const stopStreaming = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setIsStreaming(false);
    setConnectionStatus('disconnected');
  };

  const handleStreamEvent = (event: StreamEvent) => {
    switch (event.type) {
      case 'dashboard_data':
        setDashboardData(event.data);
        setError(null);
        break;
        
      case 'logs_batch':
        setRecentLogs(prev => {
          const newLogs = [...prev, ...event.data];
          return newLogs.slice(-100);
        });
        setError(null);
        break;
        
      case 'runs_batch':
        setWorkflowRuns(prev => {
          const runsMap = new Map(prev.map(run => [run.id, run]));
          event.data.forEach((runData: any) => {
            if (runData.run) {
              runsMap.set(runData.runId, runData.run);
            }
          });
          return Array.from(runsMap.values());
        });
        setError(null);
        break;
        
      case 'error':
        if (event.data.message && !event.data.message.includes('no data')) {
          setError(event.data.message);
          setConnectionStatus('error');
        }
        break;
        
      default:
        console.warn('Unknown stream event type:', event.type);
    }
  };

  const queryHistoricalData = async () => {
    try {
      setError(null);
      const response = await fetch('/api/grafana/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: customQuery,
          processLogs: true,
          startTime: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          endTime: new Date().toISOString()
        })
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      
      const data = await response.json();
      
      setDashboardData(data.dashboard);
      setRecentLogs(data.logs.slice(-100));
      setWorkflowRuns(data.runs || []);
      
      console.log(`📚 Loaded ${data.totalLogs} historical logs, ${data.processedLogs} processed`);
      
    } catch (err: any) {
      setError(`Failed to load historical data: ${err.message}`);
    }
  };

  const discoverData = async () => {
    setIsDiscovering(true);
    setDiscoveryData(null);
    
    try {
      const response = await fetch('/api/grafana/query?discover=true');
      const data = await response.json();
      setDiscoveryData(data);
    } catch (error) {
      console.error('Discovery failed:', error);
      setError('Discovery failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsDiscovering(false);
    }
  };

  useEffect(() => {
    if (autoStart && !isStreaming) {
      startStreaming();
    }
    return () => {
      stopStreaming();
    };
  }, [autoStart]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'connected': return 'text-green-500';
      case 'connecting': return 'text-yellow-500';
      case 'error': return 'text-red-500';
      default: return 'text-gray-500';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'connected': return '🟢';
      case 'connecting': return '🟡';
      case 'error': return '🔴';
      default: return '⚪';
    }
  };

  const getLogStyle = (level: string) => {
    if (level === 'ERROR') return 'bg-red-50 border-l-4 border-red-500';
    if (level === 'WARNING') return 'bg-yellow-50 border-l-4 border-yellow-500';
    return 'bg-gray-50 border-l-4 border-gray-300';
  };

  const getLevelStyle = (level: string) => {
    if (level === 'ERROR') return 'bg-red-100 text-red-800';
    if (level === 'WARNING') return 'bg-yellow-100 text-yellow-800';
    return 'bg-blue-100 text-blue-800';
  };

  const getRunStyle = (status: string) => {
    if (status === 'success') return 'bg-green-50 border-green-500';
    if (status === 'error') return 'bg-red-50 border-red-500';
    if (status === 'running') return 'bg-blue-50 border-blue-500';
    return 'bg-gray-50 border-gray-300';
  };

  const getRunIcon = (status: string) => {
    if (status === 'success') return '✅';
    if (status === 'error') return '❌';
    if (status === 'running') return '🔄';
    return '⏳';
  };

  return (
    <div className="w-full max-w-7xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border p-6">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-gray-900">
            Grafana Workflow Dashboard
          </h1>
          <div className="flex items-center space-x-2">
            <span className={`text-sm font-medium ${getStatusColor(connectionStatus)}`}>
              {getStatusIcon(connectionStatus)} {connectionStatus}
            </span>
          </div>
        </div>
        
        {/* Controls */}
        <div className="flex items-center space-x-4">
          <div className="flex-1">
            <input
              type="text"
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
              placeholder="LogQL query"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            onClick={isStreaming ? stopStreaming : startStreaming}
            className={`px-4 py-2 rounded-md font-medium ${
              isStreaming 
                ? 'bg-red-500 hover:bg-red-600 text-white' 
                : 'bg-blue-500 hover:bg-blue-600 text-white'
            }`}
            disabled={connectionStatus === 'connecting'}
          >
            {isStreaming ? '⏹️ Stop Stream' : '▶️ Start Stream'}
          </button>
          <button
            onClick={queryHistoricalData}
            className="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-md font-medium"
          >
            📚 Load Historical
          </button>
          <button
            onClick={discoverData}
            disabled={isDiscovering}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {isDiscovering ? 'Discovering...' : 'Discover Data'}
          </button>
        </div>
        
        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md">
            <p className="text-red-700 text-sm">❌ {error}</p>
          </div>
        )}
      </div>

      {/* Discovery Results */}
      {discoveryData && (
        <div className="bg-white p-4 rounded-lg shadow">
          <h3 className="text-lg font-semibold mb-3">Discovery Results</h3>
          <div className="space-y-2">
            {discoveryData.discovery?.map((result: any, index: number) => (
              <div key={index} className={`p-3 rounded border ${
                result.success 
                  ? result.logCount > 0 
                    ? 'border-green-200 bg-green-50' 
                    : 'border-yellow-200 bg-yellow-50'
                  : 'border-red-200 bg-red-50'
              }`}>
                <div className="flex justify-between items-center mb-2">
                  <code className="font-mono text-sm">{result.query}</code>
                  <span className={`text-sm font-medium ${
                    result.success 
                      ? result.logCount > 0 ? 'text-green-600' : 'text-yellow-600'
                      : 'text-red-600'
                  }`}>
                    {result.success 
                      ? `${result.logCount} logs found`
                      : 'Failed'
                    }
                  </span>
                </div>
                {result.success && result.sampleLogs?.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs text-gray-600 mb-1">Sample logs:</p>
                    {result.sampleLogs.map((log: string, i: number) => (
                      <div key={i} className="text-xs font-mono bg-white p-1 border rounded mb-1">
                        {log.length > 100 ? log.substring(0, 100) + '...' : log}
                      </div>
                    ))}
                  </div>
                )}
                {!result.success && result.error && (
                  <p className="text-xs text-red-600 mt-1">{result.error}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dashboard Stats */}
      {dashboardData && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-lg shadow-sm border p-4">
            <div className="flex items-center">
              <div className="text-2xl">📊</div>
              <div className="ml-3">
                <p className="text-sm font-medium text-gray-500">Total Runs</p>
                <p className="text-2xl font-bold text-gray-900">{dashboardData.totalRuns}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow-sm border p-4">
            <div className="flex items-center">
              <div className="text-2xl">✅</div>
              <div className="ml-3">
                <p className="text-sm font-medium text-gray-500">Successful</p>
                <p className="text-2xl font-bold text-green-600">{dashboardData.successfulRuns}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow-sm border p-4">
            <div className="flex items-center">
              <div className="text-2xl">❌</div>
              <div className="ml-3">
                <p className="text-sm font-medium text-gray-500">Failed</p>
                <p className="text-2xl font-bold text-red-600">{dashboardData.failedRuns}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-lg shadow-sm border p-4">
            <div className="flex items-center">
              <div className="text-2xl">⏱️</div>
              <div className="ml-3">
                <p className="text-sm font-medium text-gray-500">Avg Duration</p>
                <p className="text-2xl font-bold text-purple-600">
                  {dashboardData.averageDuration.toFixed(1)}s
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recent Logs */}
      <div className="bg-white rounded-lg shadow-sm border">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            Recent Logs ({recentLogs.length})
          </h2>
        </div>
        <div className="p-4">
          <div className="max-h-96 overflow-y-auto space-y-2">
            {recentLogs.slice(-20).reverse().map((log, index) => (
              <div
                key={index}
                className={`p-3 rounded-md text-sm font-mono ${getLogStyle(log.level)}`}
              >
                <div className="flex items-start space-x-2">
                  <span className="text-gray-500 text-xs">
                    {new Date(log.timestampIso).toLocaleTimeString()}
                  </span>
                  <span className={`text-xs px-2 py-1 rounded ${getLevelStyle(log.level)}`}>
                    {log.level}
                  </span>
                  <span className="text-gray-600 text-xs">{log.module}</span>
                  {log.runId && (
                    <span className="text-purple-600 text-xs bg-purple-100 px-2 py-1 rounded">
                      {log.runId}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-gray-800">{log.message}</p>
              </div>
            ))}
            {recentLogs.length === 0 && (
              <p className="text-gray-500 text-center py-8">No logs yet...</p>
            )}
          </div>
        </div>
      </div>

      {/* Workflow Runs */}
      <div className="bg-white rounded-lg shadow-sm border">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            Recent Workflow Runs ({workflowRuns.length})
          </h2>
        </div>
        <div className="p-4">
          <div className="space-y-3">
            {workflowRuns
              .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
              .slice(0, 10)
              .map((run) => (
                <div
                  key={run.id}
                  className={`p-4 rounded-lg border-l-4 ${getRunStyle(run.status)}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <span className="text-lg">
                        {getRunIcon(run.status)}
                      </span>
                      <div>
                        <p className="font-medium text-gray-900">{run.type}</p>
                        <p className="text-sm text-gray-500">{run.id}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-500">
                        {new Date(run.startTime).toLocaleString()}
                      </p>
                      {run.duration && (
                        <p className="text-sm font-medium text-purple-600">
                          {run.duration.toFixed(1)}s
                        </p>
                      )}
                    </div>
                  </div>
                  {run.events.length > 0 && (
                    <p className="mt-2 text-sm text-gray-600">
                      {run.events.length} events
                    </p>
                  )}
                </div>
              ))}
            {workflowRuns.length === 0 && (
              <p className="text-gray-500 text-center py-8">No workflow runs yet...</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
} 