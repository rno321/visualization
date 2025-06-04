"use client";

import React, { useState, useEffect } from 'react';
import { useWorkflowSocket } from '../hooks/useWorkflowSocket';
import WorkflowVisualizer from '../components/WorkflowVisualizer';
import { WorkflowRun, LogEntry } from '../types/workflow';
import { 
  Play, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Activity, 
  Server, 
  Database, 
  Mail, 
  Brain,
  Calendar,
  Eye,
  RefreshCw,
  Wifi,
  WifiOff
} from 'lucide-react';

export default function Home() {
  const [activeTab, setActiveTab] = useState('live');
  const [selectedRun, setSelectedRun] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [selectedNodeData, setSelectedNodeData] = useState<any>(null);
  
  const {
    isConnected,
    dashboardData,
    currentGraph,
    recentLogs,
    requestRunDetails,
    refreshDashboard
  } = useWorkflowSocket();

  useEffect(() => {
    // Connection happens automatically in the hook
  }, []);

  const handleRunSelect = (runId: string) => {
    setSelectedRun(runId);
    requestRunDetails(runId);
  };

  const handleNodeSelect = (nodeId: string, nodeData: any) => {
    setSelectedNode(nodeId);
    setSelectedNodeData(nodeData);
  };

  const getServiceStatusColor = (service: string) => {
    const status = dashboardData?.serviceStatus?.[service as keyof typeof dashboardData.serviceStatus] || 'unknown';
    switch (status) {
      case 'healthy': return 'bg-green-500';
      case 'warning': return 'bg-yellow-500';
      case 'error': return 'bg-red-500';
      default: return 'bg-gray-400';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success': return <CheckCircle2 className="w-4 h-4 text-green-600" />;
      case 'error': return <AlertTriangle className="w-4 h-4 text-red-600" />;
      case 'running': return <Play className="w-4 h-4 text-blue-600" />;
      default: return <Clock className="w-4 h-4 text-gray-600" />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center">
                🚀 Workflow Visualization Dashboard
              </h1>
              <p className="text-gray-600 mt-1">Calendly Event Processing Pipeline</p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                {isConnected ? (
                  <>
                    <Wifi className="w-4 h-4 text-green-600" />
                    <span className="text-sm text-green-600">Connected</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-4 h-4 text-red-600" />
                    <span className="text-sm text-red-600">Disconnected</span>
                  </>
                )}
              </div>
              <button
                onClick={refreshDashboard}
                className="flex items-center space-x-2 px-3 py-1 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Service Status Cards */}
      <div className="px-6 py-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          {/* Connection Status */}
          <div className="bg-white rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Server className="w-5 h-5 text-gray-600" />
                <span className="font-medium">Backend</span>
              </div>
              <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              {isConnected ? 'Connected' : 'Disconnected'}
            </p>
          </div>

          {/* Calendly Service */}
          <div className="bg-white rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Calendar className="w-5 h-5 text-blue-600" />
                <span className="font-medium">Calendly</span>
              </div>
              <div className={`w-3 h-3 rounded-full ${getServiceStatusColor('calendly')}`}></div>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              {dashboardData?.serviceStatus?.calendly || 'Unknown'}
            </p>
          </div>

          {/* AI Service */}
          <div className="bg-white rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Brain className="w-5 h-5 text-purple-600" />
                <span className="font-medium">AI Service</span>
              </div>
              <div className={`w-3 h-3 rounded-full ${getServiceStatusColor('ai')}`}></div>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              {dashboardData?.serviceStatus?.ai || 'Unknown'}
            </p>
          </div>

          {/* Email Service */}
          <div className="bg-white rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Mail className="w-5 h-5 text-green-600" />
                <span className="font-medium">Email</span>
              </div>
              <div className={`w-3 h-3 rounded-full ${getServiceStatusColor('email')}`}></div>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              {dashboardData?.serviceStatus?.email || 'Unknown'}
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-6">
        {/* Tabs */}
        <div className="bg-white rounded-lg shadow">
          <div className="border-b border-gray-200">
            <nav className="flex space-x-8 px-6">
              {[
                { id: 'live', name: 'Live Workflow', icon: Activity },
                { id: 'history', name: 'Run History', icon: Database },
                { id: 'logs', name: 'Live Logs', icon: Eye }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  <span>{tab.name}</span>
                </button>
              ))}
            </nav>
          </div>

          {/* Tab Content */}
          <div className="p-6">
            {activeTab === 'live' && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-semibold">Live Workflow Visualization</h2>
                  <div className="text-sm text-gray-600">
                    {dashboardData?.stats?.totalRuns || 0} total runs • {' '}
                    {dashboardData?.stats?.successfulRuns || 0} successful
                  </div>
                </div>
                
                {currentGraph ? (
                  <div className="bg-gray-50 rounded-lg" style={{ height: '600px' }}>
                    <WorkflowVisualizer
                      nodes={currentGraph.nodes}
                      edges={currentGraph.edges}
                      onNodeSelect={handleNodeSelect}
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-96 bg-gray-50 rounded-lg">
                    <div className="text-center">
                      <Activity className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">
                        {isConnected ? 'Loading workflow data...' : 'Connect to backend to view workflow'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Selected Node Details */}
                {selectedNodeData && (
                  <div className="mt-6 bg-white border rounded-lg p-4">
                    <h3 className="font-semibold mb-2">Node Details</h3>
                    <div className="space-y-2">
                      <div><strong>Name:</strong> {selectedNodeData.label}</div>
                      <div><strong>Status:</strong> {selectedNodeData.status}</div>
                      {selectedNodeData.duration && (
                        <div><strong>Duration:</strong> {selectedNodeData.duration}s</div>
                      )}
                      {selectedNodeData.module && (
                        <div><strong>Module:</strong> {selectedNodeData.module}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <div>
                <h2 className="text-xl font-semibold mb-6">Workflow Run History</h2>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Run ID
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Start Time
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Duration
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Steps
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {dashboardData?.recentRuns?.map((run) => (
                        <tr key={run.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                            {run.id.substring(0, 20)}...
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center space-x-2">
                              {getStatusIcon(run.status)}
                              <span className="text-sm text-gray-900 capitalize">{run.status}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {new Date(run.startTime).toLocaleString()}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {run.duration?.toFixed(2)}s
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {run.steps?.length || 0}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                            <button
                              onClick={() => handleRunSelect(run.id)}
                              className="text-blue-600 hover:text-blue-900"
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  
                  {(!dashboardData?.recentRuns || dashboardData.recentRuns.length === 0) && (
                    <div className="text-center py-12">
                      <Database className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">No workflow runs found</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'logs' && (
              <div>
                <h2 className="text-xl font-semibold mb-6">Live Logs</h2>
                <div className="bg-black rounded-lg p-4 h-96 overflow-y-auto">
                  <div className="font-mono text-sm">
                    {recentLogs?.map((log, index) => (
                      <div
                        key={log.id || index}
                        className={`mb-1 ${
                          log.level === 'ERROR' ? 'text-red-400' :
                          log.level === 'WARNING' ? 'text-yellow-400' :
                          log.level === 'INFO' ? 'text-green-400' :
                          'text-gray-300'
                        }`}
                      >
                        <span className="text-gray-500">
                          [{new Date(log.timestamp).toLocaleTimeString()}]
                        </span>
                        <span className="text-blue-400 ml-2">[{log.module}]</span>
                        <span className="ml-2">{log.message}</span>
                      </div>
                    ))}
                  </div>
                  
                  {(!recentLogs || recentLogs.length === 0) && (
                    <div className="text-center py-12">
                      <Eye className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-400">No recent logs</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stats Summary */}
      {dashboardData?.stats && (
        <div className="px-6 py-4">
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">Statistics</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">
                  {dashboardData.stats.totalRuns}
                </div>
                <div className="text-sm text-gray-600">Total Runs</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {dashboardData.stats.successfulRuns}
                </div>
                <div className="text-sm text-gray-600">Successful</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-red-600">
                  {dashboardData.stats.failedRuns}
                </div>
                <div className="text-sm text-gray-600">Failed</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-600">
                  {dashboardData.stats.averageDuration?.toFixed(2)}s
                </div>
                <div className="text-sm text-gray-600">Avg Duration</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
