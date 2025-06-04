'use client';

import React, { useState, useEffect, useRef } from 'react';
import { LogEntry, WorkflowRun, DashboardData } from '@/lib/logParser';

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
  const [workflowRuns, setWorkflowRuns] = useState<Map<string, WorkflowRun>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  
  const eventSourceRef = useRef<EventSource | null>(null);
  const [customQuery, setCustomQuery] = useState(grafanaQuery);

  // Start streaming from Grafana
  const startStreaming = () => {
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
  };

  // Stop streaming
  const stopStreaming = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setIsStreaming(false);
    setConnectionStatus('disconnected');
  };

  // Handle incoming stream events
  const handleStreamEvent = (event: StreamEvent) => {
    switch (event.type) {
      case 'dashboard_data':
        setDashboardData(event.data);
        break;
        
      case 'logs_batch':
        setRecentLogs(prev => {
          const newLogs = [...prev, ...event.data];
          return newLogs.slice(-100); // Keep last 100 logs
        });
        break;
        
      case 'runs_batch':
        setWorkflowRuns(prev => {
          const newMap = new Map(prev);
          event.data.forEach((runData: any) => {
            if (runData.run) {
              newMap.set(runData.runId, runData.run);
            }
          });
          return newMap;
        });
        break;
        
      case 'error':
        setError(event.data.message);
        setConnectionStatus('error');
        break;
        
      default:
        console.warn('Unknown stream event type:', event.type);
    }
  };

  // Query historical data
  const queryHistoricalData = async () => {
    try {
      setError(null);
      const response = await fetch('/api/grafana/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: customQuery,
          processLogs: true,
          startTime: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // Last 24 hours
          endTime: new Date().toISOString()
        })
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      
      const data = await response.json();
      
      // Update state with historical data
      setDashboardData(data.dashboard);
      setRecentLogs(data.logs.slice(-100));
      
      const runsMap = new Map();
      data.runs.forEach((run: any) => {
        runsMap.set(run.id, run);
      });
      setWorkflowRuns(runsMap);
      
      console.log(`📚 Loaded ${data.totalLogs} historical logs, ${data.processedLogs} processed`);
      
    } catch (err) {
      setError(`Failed to load historical data: ${err.message}`);
    }
  };

  // Auto-start streaming
  useEffect(() => {
    if (autoStart) {
      startStreaming();
    }
    
    return () => {
      stopStreaming();
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopStreaming();
    };
  }, []);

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
              placeholder="LogQL query (e.g., {job=\"app\"} |= \"RUN:\")"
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
        </div>
        
        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md">
            <p className="text-red-700 text-sm">❌ {error}</p>
          </div>
        )}
      </div>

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
                className={`p-3 rounded-md text-sm font-mono ${
                  log.level === 'ERROR' ? 'bg-red-50 border-l-4 border-red-500' :
                  log.level === 'WARNING' ? 'bg-yellow-50 border-l-4 border-yellow-500' :
                  'bg-gray-50 border-l-4 border-gray-300'
                }`}
              >
                <div className="flex items-start space-x-2">
                  <span className="text-gray-500 text-xs">
                    {new Date(log.timestampIso).toLocaleTimeString()}
                  </span>
                  <span className={`text-xs px-2 py-1 rounded ${
                    log.level === 'ERROR' ? 'bg-red-100 text-red-800' :
                    log.level === 'WARNING' ? 'bg-yellow-100 text-yellow-800' :
                    'bg-blue-100 text-blue-800'
                  }`}>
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
            Recent Workflow Runs ({workflowRuns.size})
          </h2>
        </div>
        <div className="p-4">
          <div className="space-y-3">
            {Array.from(workflowRuns.values())
              .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
              .slice(0, 10)
              .map((run) => (
                <div
                  key={run.id}
                  className={`p-4 rounded-lg border-l-4 ${
                    run.status === 'success' ? 'bg-green-50 border-green-500' :
                    run.status === 'error' ? 'bg-red-50 border-red-500' :
                    run.status === 'running' ? 'bg-blue-50 border-blue-500' :
                    'bg-gray-50 border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <span className={`text-lg ${
                        run.status === 'success' ? '✅' :
                        run.status === 'error' ? '❌' :
                        run.status === 'running' ? '🔄' : '⏳'
                      }`}></span>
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
            {workflowRuns.size === 0 && (
              <p className="text-gray-500 text-center py-8">No workflow runs yet...</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
} 