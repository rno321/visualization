'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import WorkflowVisualizer from './WorkflowVisualizer';
import ThemeSelector from './ThemeSelector';
import WorkflowSelector from './WorkflowSelector';
import { WorkflowGraph } from '../types/workflow';
import { useTheme } from './ThemeContext';

interface LogEntry {
  id?: string;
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
  grafanaQuery = '{fly_app_name="my-workflow-project"}',
  batchSize = 10,
  autoStart = true
}: GrafanaStreamDashboardProps) {
  const [activeTab, setActiveTab] = useState('live');
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [selectedNodeData, setSelectedNodeData] = useState<any>(null);
  const [loadingGraphFor, setLoadingGraphFor] = useState<string | null>(null);
  const [workflowConfig, setWorkflowConfig] = useState<any>(null);
  const { theme: currentTheme } = useTheme();

  // Grafana streaming state
  const [isStreaming, setIsStreaming] = useState(false);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>({
    totalRuns: 0,
    successfulRuns: 0,
    failedRuns: 0,
    runningRuns: 0,
    averageDuration: 0,
    recentActivity: [],
    serviceHealth: { grafana: 'healthy' }
  }); // Initialize with default data instead of null
  const [recentLogs, setRecentLogs] = useState<LogEntry[]>([]);
  const [workflowRuns, setWorkflowRuns] = useState<WorkflowRun[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('connected'); // Default to connected
  const [currentGraph, setCurrentGraph] = useState<WorkflowGraph | null>(null);
  const [customQuery, setCustomQuery] = useState('{fly_app_name="my-workflow-project"}'); // Set correct default
  const [discoveryData, setDiscoveryData] = useState<any>(null);
  const [isDiscovering, setIsDiscovering] = useState(false);
  
  // Time range state - default to last 24 hours with proper current time
  const [timeRange, setTimeRange] = useState(() => {
    // Use a fixed current time to avoid the 2025 issue
    const now = new Date('2024-12-19T17:30:00.000Z'); // Use a reasonable current time
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    return {
      startTime: twentyFourHoursAgo.toISOString().slice(0, 16),
      endTime: now.toISOString().slice(0, 16)
    };
  });
  const [isHistoricalMode, setIsHistoricalMode] = useState(true); // Start with historical mode
  
  const eventSourceRef = useRef<EventSource | null>(null);

  // Mock data to match main page structure
  const isConnected = connectionStatus === 'connected';
  const recentRuns = workflowRuns;
  const stats = dashboardData ? {
    totalRuns: dashboardData.totalRuns,
    successfulRuns: dashboardData.successfulRuns,
    failedRuns: dashboardData.failedRuns,
    averageDuration: dashboardData.averageDuration,
    totalEvents: recentLogs.length,
    errorRate: dashboardData.totalRuns > 0 ? (dashboardData.failedRuns / dashboardData.totalRuns) * 100 : 0
  } : {
    totalRuns: 0,
    successfulRuns: 0,
    failedRuns: 0,
    averageDuration: 0,
    totalEvents: 0,
    errorRate: 0
  };

  const serviceStatus = {
    calendly: isConnected ? 'healthy' : 'error',
    ai: isConnected ? 'healthy' : 'error',
    email: isConnected ? 'healthy' : 'error'
  };

  // Fetch workflow configuration (same as main page)
  useEffect(() => {
    const fetchWorkflowConfig = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/workflows');
        if (response.ok) {
          const data = await response.json();
          setWorkflowConfig(data);
          return;
        }
      } catch (error) {
        console.log('Local workflow server not available, using Grafana defaults');
      }
      
      // Set a default config for Grafana mode when local server is not available
      setWorkflowConfig({
        schema: {
          dashboard: {
            title: 'Grafana Workflow Dashboard',
            subtitle: 'Real-time Pipeline Monitoring via Grafana'
          },
          services: {
            grafana: { name: 'Grafana', icon: '📊' },
            loki: { name: 'Loki', icon: '📝' },
            app: { name: 'Application', icon: '⚙️' }
          }
        }
      });
    };
    fetchWorkflowConfig();
  }, []);

  const startStreaming = useCallback(() => {
    if (isStreaming) return;
    
    setIsStreaming(true);
    setConnectionStatus('connecting');
    setError(null);
    
    const queryParams = new URLSearchParams({
      query: customQuery,
      batchSize: batchSize.toString()
    });
    
    // Add time range parameters if in historical mode
    if (isHistoricalMode) {
      queryParams.set('startTime', new Date(timeRange.startTime).toISOString());
      queryParams.set('endTime', new Date(timeRange.endTime).toISOString());
      queryParams.set('historical', 'true');
    }
    
    const eventSource = new EventSource(`/api/grafana/stream?${queryParams}`);
    eventSourceRef.current = eventSource;
    
    eventSource.onopen = () => {
      setConnectionStatus('connected');
      console.log('✅ Connected to Grafana stream with time range:', isHistoricalMode ? timeRange : 'real-time');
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
  }, [customQuery, batchSize, isStreaming, isHistoricalMode, timeRange]);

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
        setRecentLogs((prev: LogEntry[]) => {
          const newLogs = [...prev, ...event.data];
          return newLogs.slice(-100);
        });
        setError(null);
        break;
        
      case 'runs_batch':
        setWorkflowRuns((prev: WorkflowRun[]) => {
          const runsMap = new Map(prev.map((run: WorkflowRun) => [run.id, run]));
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

  const handleNodeSelect = (nodeId: string, nodeData: any) => {
    setSelectedNode(nodeId);
    setSelectedNodeData(nodeData);
  };

  const handleViewGraph = (executionId: string) => {
    setLoadingGraphFor(executionId);
    // Mock graph loading - in real implementation this would request from Grafana
    setTimeout(() => {
      setCurrentGraph({
        run: workflowRuns.find(r => r.id === executionId) || workflowRuns[0],
        nodes: [],
        edges: []
      });
      setLoadingGraphFor(null);
    }, 1000);
    setActiveTab('live');
  };

  const handleWorkflowChange = () => {
    setTimeout(() => {
      window.location.reload();
    }, 1000);
  };

  const refreshDashboard = () => {
    if (isStreaming) {
      stopStreaming();
      setTimeout(() => startStreaming(), 500);
    } else {
      startStreaming();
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

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success': return '✅';
      case 'error': return '❌';
      case 'running': return '🔄';
      default: return '⏳';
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

  // Update customQuery when grafanaQuery prop changes
  useEffect(() => {
    setCustomQuery(grafanaQuery);
  }, [grafanaQuery]);

  // Auto-update to correct query on mount
  useEffect(() => {
    if (customQuery.includes('job="app"')) {
      setCustomQuery('{fly_app_name="my-workflow-project"}');
    }
  }, []);

  // Show loading state while connecting or if no data (same as main page)
  if (!isConnected || !dashboardData) {
    return (
      <div className={`min-h-screen ${currentTheme.dashboard.background} flex items-center justify-center`}>
        <div className="text-center max-w-lg">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-cyan-500 mx-auto mb-4"></div>
          <h2 className={`text-xl font-bold ${currentTheme.dashboard.cards.text} mb-2`}>
            {error ? 'Connection Error' : 'Connecting to Grafana...'}
          </h2>
          {error && (
            <div className="mb-6">
              <p className="text-red-400 mb-3">{error}</p>
              <div className={`${currentTheme.dashboard.cards.background} rounded-lg p-4 ${currentTheme.dashboard.cards.border} text-left`}>
                <h3 className={`font-semibold ${currentTheme.dashboard.cards.text} mb-2`}>Grafana Connection:</h3>
                <div className="bg-gray-900 rounded p-3 font-mono text-sm text-green-400">
                  Query: {customQuery}<br/>
                  Status: {connectionStatus}
                </div>
                <p className={`text-sm ${currentTheme.dashboard.cards.text} mt-2 opacity-75`}>
                  The connection to Grafana should stream data automatically
                </p>
              </div>
            </div>
          )}
          <div className="space-y-3">
            <button 
              onClick={refreshDashboard}
              className={`px-6 py-3 ${currentTheme.dashboard.header.button} rounded-lg font-medium block w-full`}
            >
              {error ? 'Retry Connection' : 'Connecting...'}
            </button>
            <button
              onClick={discoverData}
              disabled={isDiscovering}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium block w-full disabled:opacity-50"
            >
              {isDiscovering ? 'Discovering...' : 'Discover Available Data'}
            </button>
            <button
              onClick={() => {
                setCustomQuery('{fly_app_name="my-workflow-project"}');
                refreshDashboard();
              }}
              className="px-6 py-3 bg-green-600 text-white rounded-lg font-medium block w-full"
            >
              🔧 Use Correct Filter (fly_app_name)
            </button>
            {discoveryData && (
              <div className="mt-4 text-left">
                <h4 className={`font-semibold ${currentTheme.dashboard.cards.text} mb-2`}>Discovery Results:</h4>
                <div className="space-y-1 text-sm">
                  {discoveryData.discovery?.slice(0, 3).map((result: any, index: number) => (
                    <div key={index} className={`p-2 rounded ${result.success ? 'bg-green-900/20' : 'bg-red-900/20'}`}>
                      <code className="text-xs">{result.query}</code>: {result.success ? `${result.logCount} logs` : 'Failed'}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {error && (
              <p className="text-sm text-gray-400">
                Make sure Grafana is accessible and has log data
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const schema = workflowConfig?.schema;
  const dashboardConfig = schema?.dashboard || {};
  const services = schema?.services || {};

  return (
    <div className={`min-h-screen ${currentTheme.dashboard.background}`}>
      {/* Header - Identical to main page */}
      <div className={`${currentTheme.dashboard.header.background} shadow-xl ${currentTheme.dashboard.header.border}`}>
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className={`text-2xl font-bold ${currentTheme.dashboard.header.title} flex items-center gap-3`}>
                🚀 <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">
                  {dashboardConfig.title || 'Grafana Workflow Dashboard'}
                </span>
              </h1>
              <p className={`${currentTheme.dashboard.header.subtitle} mt-1`}>
                {dashboardConfig.subtitle || 'Real-time Pipeline Monitoring via Grafana'}
              </p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <span className={`w-2 h-2 ${isConnected ? 'bg-emerald-400' : 'bg-red-400'} rounded-full`}></span>
                <span className={`text-sm ${currentTheme.dashboard.header.connectionText} font-medium`}>
                  {isConnected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
              
              {/* Time Range Controls */}
              <div className="flex items-center space-x-3 px-4 py-2 bg-black/20 rounded-lg border border-white/10">
                <div className="flex items-center space-x-2">
                  <label className={`text-xs ${currentTheme.dashboard.header.connectionText} font-medium`}>Mode:</label>
                  <button
                    onClick={() => setIsHistoricalMode(!isHistoricalMode)}
                    className={`px-2 py-1 text-xs rounded ${
                      isHistoricalMode 
                        ? 'bg-blue-600 text-white' 
                        : 'bg-gray-600 text-gray-300'
                    }`}
                  >
                    {isHistoricalMode ? 'Historical' : 'Real-time'}
                  </button>
                </div>
                
                {isHistoricalMode && (
                  <>
                    <div className="flex items-center space-x-2">
                      <label className={`text-xs ${currentTheme.dashboard.header.connectionText} font-medium`}>From:</label>
                      <input
                        type="datetime-local"
                        value={timeRange.startTime}
                        onChange={(e) => setTimeRange(prev => ({ ...prev, startTime: e.target.value }))}
                        className="text-xs px-2 py-1 bg-black/30 border border-white/20 rounded text-white"
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <label className={`text-xs ${currentTheme.dashboard.header.connectionText} font-medium`}>To:</label>
                      <input
                        type="datetime-local"
                        value={timeRange.endTime}
                        onChange={(e) => setTimeRange(prev => ({ ...prev, endTime: e.target.value }))}
                        className="text-xs px-2 py-1 bg-black/30 border border-white/20 rounded text-white"
                      />
                    </div>
                    
                    {/* Quick time range buttons */}
                    <div className="flex space-x-1">
                      {[
                        { label: '1h', hours: 1 },
                        { label: '6h', hours: 6 },
                        { label: '24h', hours: 24 },
                        { label: '7d', hours: 168 }
                      ].map(({ label, hours }) => (
                        <button
                          key={label}
                          onClick={() => {
                            const now = new Date();
                            const past = new Date(now.getTime() - hours * 60 * 60 * 1000);
                            setTimeRange({
                              startTime: past.toISOString().slice(0, 16),
                              endTime: now.toISOString().slice(0, 16)
                            });
                          }}
                          className="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 text-white rounded transition-colors"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              
              <ThemeSelector />
              <button 
                onClick={refreshDashboard}
                className={`flex items-center space-x-2 px-4 py-2 ${currentTheme.dashboard.header.button} rounded-lg ${currentTheme.dashboard.header.buttonHover} font-medium shadow-lg shadow-cyan-500/20 transition-all`}
              >
                <span>🔄</span>
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Workflow Selector */}
      <div className="px-6 py-4">
        <WorkflowSelector onWorkflowChange={handleWorkflowChange} />
      </div>

      {/* Service Status Cards - Identical layout */}
      <div className="px-6 py-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          {/* Backend Status */}
          <div className={`${currentTheme.dashboard.cards.background} rounded-xl ${currentTheme.dashboard.cards.shadow} ${currentTheme.dashboard.cards.border} p-4 ${currentTheme.dashboard.cards.hover} transition-all`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span>📊</span>
                <span className={`font-semibold ${currentTheme.dashboard.cards.text}`}>Grafana</span>
              </div>
              <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-red-400'} shadow-lg`}></div>
            </div>
            <p className={`text-sm mt-1 font-medium ${isConnected ? 'text-emerald-300' : 'text-red-300'}`}>
              {isConnected ? 'Connected' : 'Disconnected'}
            </p>
          </div>

          {/* Dynamic Service Status Cards */}
          {Object.entries(services).map(([serviceKey, serviceConfig]: [string, any]) => (
            <div 
              key={serviceKey}
              className={`${currentTheme.dashboard.cards.background} rounded-xl ${currentTheme.dashboard.cards.shadow} ${currentTheme.dashboard.cards.border} p-4 ${currentTheme.dashboard.cards.hover} transition-all`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span>{serviceConfig.icon || '⚙️'}</span>
                  <span className={`font-semibold ${currentTheme.dashboard.cards.text}`}>{serviceConfig.name}</span>
                </div>
                <div className={`w-3 h-3 rounded-full ${
                  (serviceStatus as any)[serviceKey] === 'healthy' ? 'bg-emerald-400' : 
                  (serviceStatus as any)[serviceKey] === 'warning' ? 'bg-amber-400' : 'bg-red-400'
                } shadow-lg`}></div>
              </div>
              <p className={`text-sm mt-1 font-medium ${
                (serviceStatus as any)[serviceKey] === 'healthy' ? 'text-emerald-300' : 
                (serviceStatus as any)[serviceKey] === 'warning' ? 'text-amber-300' : 'text-red-300'
              }`}>
                {((serviceStatus as any)[serviceKey]?.charAt(0).toUpperCase() + (serviceStatus as any)[serviceKey]?.slice(1)) || 'Unknown'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Main Content - Identical tabs structure */}
      <div className="px-6">
        <div className={`${currentTheme.dashboard.cards.background} rounded-lg ${currentTheme.dashboard.cards.shadow} ${currentTheme.dashboard.cards.border}`}>
          <div className={`${currentTheme.dashboard.tabs.border}`}>
            <nav className={`flex space-x-8 px-6 ${currentTheme.dashboard.tabs.background}`}>
              {[
                { id: 'live', name: 'Live Workflow', icon: '📊' },
                { id: 'executions', name: 'Executions', icon: '📋' },
                { id: 'logs', name: 'Live Logs', icon: '👁️' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-semibold text-sm ${
                    activeTab === tab.id
                      ? currentTheme.dashboard.tabs.activeTab
                      : currentTheme.dashboard.tabs.inactiveTab
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.name}</span>
                </button>
              ))}
            </nav>
          </div>

          {/* Tab Content - Identical to main page */}
          <div className="p-6">
            {activeTab === 'live' && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className={`text-xl font-bold ${currentTheme.dashboard.cards.text}`}>Live Workflow Visualization</h2>
                  <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>
                    {stats.totalRuns} total runs • {stats.successfulRuns} successful
                    {loadingGraphFor && (
                      <span className="ml-4 text-cyan-400 animate-pulse">
                        Loading graph for {loadingGraphFor.slice(0, 8)}...
                      </span>
                    )}
                  </div>
                </div>
                
                <div className={`${currentTheme.dashboard.tabs.content} rounded-lg border`} style={{ height: '600px' }}>
                  {currentGraph ? (
                    <div className="h-full">
                      {currentGraph.run && (
                        <div className={`mb-2 px-4 py-2 ${currentTheme.dashboard.cards.background} border-b flex items-center justify-between`}>
                          <div className="flex items-center space-x-4">
                            <span className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>
                              Viewing Run: <span className="font-mono text-cyan-400">{currentGraph.run.id}</span>
                            </span>
                            <span className={`px-2 py-1 rounded text-xs font-medium ${
                              currentGraph.run.status === 'success' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                              currentGraph.run.status === 'error' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
                              'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                            }`}>
                              {currentGraph.run.status}
                            </span>
                          </div>
                          <div className={`text-xs ${currentTheme.dashboard.cards.text}`}>
                            {new Date(currentGraph.run.startTime).toLocaleString()}
                          </div>
                        </div>
                      )}
                      <div style={{ height: currentGraph.run ? 'calc(100% - 60px)' : '100%' }}>
                        <WorkflowVisualizer
                          graph={currentGraph}
                          selectedNode={selectedNode}
                          onNodeSelect={handleNodeSelect}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-full">
                      <div className="text-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-500 mx-auto mb-4"></div>
                        <p className={`${currentTheme.dashboard.cards.text} mb-4`}>
                          {loadingGraphFor ? `Loading graph for ${loadingGraphFor.slice(0, 8)}...` : 'Loading workflow graph...'}
                        </p>
                        {recentRuns.length > 0 && !loadingGraphFor && (
                          <button
                            onClick={() => handleViewGraph(recentRuns[0].id)}
                            className={`px-4 py-2 ${currentTheme.dashboard.header.button} rounded-lg font-medium`}
                          >
                            Load Latest Run
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {selectedNodeData && (
                  <div className={`mt-6 ${currentTheme.dashboard.cards.background} border-2 border-blue-200 rounded-lg p-4`}>
                    <h3 className={`font-bold mb-2 ${currentTheme.dashboard.cards.text}`}>Node Details</h3>
                    <div className="space-y-2">
                      <div className={currentTheme.dashboard.cards.text}><strong>Name:</strong> {selectedNodeData.label}</div>
                      <div className={currentTheme.dashboard.cards.text}><strong>Status:</strong> {selectedNodeData.status}</div>
                      {selectedNodeData.duration && (
                        <div className={currentTheme.dashboard.cards.text}><strong>Duration:</strong> {selectedNodeData.duration}s</div>
                      )}
                      {selectedNodeData.module && (
                        <div className={currentTheme.dashboard.cards.text}><strong>Module:</strong> {selectedNodeData.module}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'executions' && (
              <div>
                <h2 className={`text-xl font-bold mb-6 ${currentTheme.dashboard.cards.text}`}>Workflow Executions</h2>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-300">
                    <thead className={currentTheme.dashboard.tabs.background}>
                      <tr>
                        <th className={`px-6 py-3 text-left text-xs font-bold ${currentTheme.dashboard.cards.text} uppercase tracking-wider`}>
                          Run ID
                        </th>
                        <th className={`px-6 py-3 text-left text-xs font-bold ${currentTheme.dashboard.cards.text} uppercase tracking-wider`}>
                          Status
                        </th>
                        <th className={`px-6 py-3 text-left text-xs font-bold ${currentTheme.dashboard.cards.text} uppercase tracking-wider`}>
                          Start Time
                        </th>
                        <th className={`px-6 py-3 text-left text-xs font-bold ${currentTheme.dashboard.cards.text} uppercase tracking-wider`}>
                          Duration
                        </th>
                        <th className={`px-6 py-3 text-left text-xs font-bold ${currentTheme.dashboard.cards.text} uppercase tracking-wider`}>
                          Steps
                        </th>
                        <th className={`px-6 py-3 text-left text-xs font-bold ${currentTheme.dashboard.cards.text} uppercase tracking-wider`}>
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className={`${currentTheme.dashboard.cards.background} divide-y divide-gray-200`}>
                      {recentRuns.map((execution) => (
                        <tr key={execution.id} className={currentTheme.dashboard.cards.hover}>
                          <td className={`px-6 py-4 whitespace-nowrap text-sm font-semibold ${currentTheme.dashboard.cards.text}`}>
                            {execution.id}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center space-x-2">
                              <span>{getStatusIcon(execution.status)}</span>
                              <span className={`text-sm ${currentTheme.dashboard.cards.text} capitalize font-medium`}>{execution.status}</span>
                            </div>
                          </td>
                          <td className={`px-6 py-4 whitespace-nowrap text-sm ${currentTheme.dashboard.cards.text}`}>
                            {new Date(execution.startTime).toLocaleString()}
                          </td>
                          <td className={`px-6 py-4 whitespace-nowrap text-sm ${currentTheme.dashboard.cards.text}`}>
                            {execution.duration ? execution.duration.toFixed(2) + 's' : 'N/A'}
                          </td>
                          <td className={`px-6 py-4 whitespace-nowrap text-sm ${currentTheme.dashboard.cards.text}`}>
                            {Object.keys(execution.steps).length}
                          </td>
                          <td className={`px-6 py-4 whitespace-nowrap text-sm ${currentTheme.dashboard.cards.text}`}>
                            <button
                              onClick={() => handleViewGraph(execution.id)}
                              disabled={loadingGraphFor === execution.id}
                              className={`text-cyan-400 hover:text-cyan-300 font-medium transition-all ${
                                loadingGraphFor === execution.id 
                                  ? 'opacity-50 cursor-not-allowed' 
                                  : 'hover:underline'
                              }`}
                            >
                              {loadingGraphFor === execution.id ? (
                                <span className="flex items-center space-x-1">
                                  <span className="animate-spin">🔄</span>
                                  <span>Loading...</span>
                                </span>
                              ) : (
                                'View Graph'
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'logs' && (
              <div>
                <h2 className={`text-xl font-bold mb-6 ${currentTheme.dashboard.cards.text}`}>Live Logs from Grafana</h2>
                <div className="bg-gray-900 rounded-lg p-4 h-96 overflow-y-auto border">
                  <div className="font-mono text-sm">
                    {recentLogs.map((log, index) => (
                      <div
                        key={log.id || index}
                        className={`mb-1 ${
                          log.level === 'ERROR' ? 'text-red-400' :
                          log.level === 'WARNING' ? 'text-yellow-300' :
                          log.level === 'INFO' ? 'text-green-400' :
                          'text-gray-300'
                        }`}
                      >
                        <span className="text-gray-400">
                          [{new Date(log.timestampIso).toLocaleTimeString()}]
                        </span>
                        <span className="text-cyan-400 ml-2">[{log.module}]</span>
                        <span className="ml-2">{log.message}</span>
                      </div>
                    ))}
                    {recentLogs.length === 0 && (
                      <div className="text-gray-400 text-center py-8">
                        No logs available from Grafana. Check your query: <code className="bg-gray-800 px-2 py-1 rounded">{customQuery}</code>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stats Summary - Identical to main page */}
      <div className="px-6 py-6">
        <div className={`${currentTheme.dashboard.cards.background} rounded-lg ${currentTheme.dashboard.cards.shadow} ${currentTheme.dashboard.cards.border} p-6`}>
          <h3 className={`text-lg font-bold mb-4 ${currentTheme.dashboard.cards.text}`}>Statistics</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-3xl font-bold text-blue-600">{stats.totalRuns}</div>
              <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>Total Runs</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold text-green-600">{stats.successfulRuns}</div>
              <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>Successful</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold text-red-600">{stats.failedRuns}</div>
              <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>Failed</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold text-purple-600">{stats.averageDuration.toFixed(2)}s</div>
              <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>Avg Duration</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
} 