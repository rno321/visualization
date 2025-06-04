"use client";

import React, { useState } from 'react';
import WorkflowVisualizer from '../components/WorkflowVisualizer';
import ThemeSelector from '../components/ThemeSelector';
import { WorkflowGraph } from '../types/workflow';
import { themes, CURRENT_THEME } from '../types/themes';

// Get current theme
const currentTheme = themes[CURRENT_THEME];

// Mock data for testing
const mockGraph: WorkflowGraph = {
  run: {
    id: 'test-run-123',
    type: 'calendly_event',
    status: 'success',
    startTime: new Date().toISOString(),
    duration: 5.5,
    steps: []
  },
  nodes: [
    {
      id: 'start',
      type: 'start',
      position: { x: 50, y: 100 },
      data: { 
        label: 'Workflow Start',
        status: 'success',
        module: 'workflow_engine'
      }
    },
    {
      id: 'calendly',
      type: 'step',
      position: { x: 400, y: 100 },
      data: { 
        label: 'Calendly Event', 
        status: 'success',
        module: 'calendly_processor',
        duration: 1.2
      }
    },
    {
      id: 'ai',
      type: 'step', 
      position: { x: 750, y: 100 },
      data: { 
        label: 'AI Summarization',
        status: 'success', 
        module: 'ai_service',
        duration: 3.5
      }
    },
    {
      id: 'email',
      type: 'step',
      position: { x: 1100, y: 100 },
      data: { 
        label: 'Send Email',
        status: 'success',
        module: 'email_service', 
        duration: 0.8
      }
    },
    {
      id: 'end',
      type: 'end',
      position: { x: 1450, y: 100 },
      data: { 
        label: 'Workflow Complete', 
        status: 'success',
        module: 'workflow_engine'
      }
    }
  ],
  edges: [
    { id: 'e1', source: 'start', target: 'calendly', type: 'default' },
    { id: 'e2', source: 'calendly', target: 'ai', type: 'default' },
    { id: 'e3', source: 'ai', target: 'email', type: 'default' },
    { id: 'e4', source: 'email', target: 'end', type: 'default' }
  ]
};

// Mock execution history
const mockExecutions = [
  {
    id: 'run_001',
    status: 'success',
    startTime: '2024-01-15T10:30:00Z',
    duration: 5.2,
    steps: 4
  },
  {
    id: 'run_002', 
    status: 'success',
    startTime: '2024-01-15T09:15:00Z',
    duration: 4.8,
    steps: 4
  },
  {
    id: 'run_003',
    status: 'error',
    startTime: '2024-01-15T08:45:00Z', 
    duration: 2.1,
    steps: 2
  }
];

// Mock logs
const mockLogs = [
  {
    id: 'log_001',
    timestamp: new Date(Date.now() - 5000).toISOString(),
    level: 'INFO',
    module: 'calendly_processor',
    message: 'Successfully processed Calendly webhook event'
  },
  {
    id: 'log_002',
    timestamp: new Date(Date.now() - 15000).toISOString(),
    level: 'INFO', 
    module: 'ai_service',
    message: 'Generated summary for meeting content'
  },
  {
    id: 'log_003',
    timestamp: new Date(Date.now() - 25000).toISOString(),
    level: 'INFO',
    module: 'email_service', 
    message: 'Email notification sent successfully'
  },
  {
    id: 'log_004',
    timestamp: new Date(Date.now() - 35000).toISOString(),
    level: 'WARNING',
    module: 'ai_service',
    message: 'API rate limit approaching threshold'
  }
];

export default function Home() {
  const [activeTab, setActiveTab] = useState('live');
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [selectedNodeData, setSelectedNodeData] = useState<any>(null);

  const handleNodeSelect = (nodeId: string, nodeData: any) => {
    setSelectedNode(nodeId);
    setSelectedNodeData(nodeData);
  };

  const handleThemeChange = (themeKey: string) => {
    // Note: To actually change the theme, you would need to update the CURRENT_THEME
    // in the themes.ts file or implement a global theme context
    console.log('Selected theme:', themeKey);
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success': return '✅';
      case 'error': return '❌';
      case 'running': return '🔄';
      default: return '⏳';
    }
  };

  return (
    <div className={`min-h-screen ${currentTheme.dashboard.background}`}>
      {/* Header */}
      <div className={`${currentTheme.dashboard.header.background} shadow-xl ${currentTheme.dashboard.header.border}`}>
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className={`text-2xl font-bold ${currentTheme.dashboard.header.title} flex items-center gap-3`}>
                🚀 <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">Workflow Visualization Dashboard</span>
              </h1>
              <p className={`${currentTheme.dashboard.header.subtitle} mt-1`}>Calendly Event Processing Pipeline</p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <span className={`w-2 h-2 ${currentTheme.dashboard.header.connectionDot} rounded-full`}></span>
                <span className={`text-sm ${currentTheme.dashboard.header.connectionText} font-medium`}>Connected</span>
              </div>
              <ThemeSelector onThemeChange={handleThemeChange} />
              <button className={`flex items-center space-x-2 px-4 py-2 ${currentTheme.dashboard.header.button} rounded-lg ${currentTheme.dashboard.header.buttonHover} font-medium shadow-lg shadow-cyan-500/20 transition-all`}>
                <span>🔄</span>
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Service Status Cards */}
      <div className="px-6 py-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className={`${currentTheme.dashboard.cards.background} rounded-xl ${currentTheme.dashboard.cards.shadow} ${currentTheme.dashboard.cards.border} p-4 ${currentTheme.dashboard.cards.hover} transition-all`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span>🖥️</span>
                <span className={`font-semibold ${currentTheme.dashboard.cards.text}`}>Backend</span>
              </div>
              <div className="w-3 h-3 rounded-full bg-emerald-400 shadow-lg shadow-emerald-400/50"></div>
            </div>
            <p className="text-sm text-emerald-300 mt-1 font-medium">Connected</p>
          </div>

          <div className={`${currentTheme.dashboard.cards.background} rounded-xl ${currentTheme.dashboard.cards.shadow} ${currentTheme.dashboard.cards.border} p-4 ${currentTheme.dashboard.cards.hover} transition-all`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span>📅</span>
                <span className={`font-semibold ${currentTheme.dashboard.cards.text}`}>Calendly</span>
              </div>
              <div className="w-3 h-3 rounded-full bg-emerald-400 shadow-lg shadow-emerald-400/50"></div>
            </div>
            <p className="text-sm text-emerald-300 mt-1 font-medium">Healthy</p>
          </div>

          <div className={`${currentTheme.dashboard.cards.background} rounded-xl ${currentTheme.dashboard.cards.shadow} ${currentTheme.dashboard.cards.border} p-4 hover:shadow-amber-400/20 hover:shadow-lg transition-all`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span>🧠</span>
                <span className={`font-semibold ${currentTheme.dashboard.cards.text}`}>AI Service</span>
              </div>
              <div className="w-3 h-3 rounded-full bg-amber-400 shadow-lg shadow-amber-400/50"></div>
            </div>
            <p className="text-sm text-amber-300 mt-1 font-medium">Warning</p>
          </div>

          <div className={`${currentTheme.dashboard.cards.background} rounded-xl ${currentTheme.dashboard.cards.shadow} ${currentTheme.dashboard.cards.border} p-4 ${currentTheme.dashboard.cards.hover} transition-all`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span>📧</span>
                <span className={`font-semibold ${currentTheme.dashboard.cards.text}`}>Email</span>
              </div>
              <div className="w-3 h-3 rounded-full bg-emerald-400 shadow-lg shadow-emerald-400/50"></div>
            </div>
            <p className="text-sm text-emerald-300 mt-1 font-medium">Healthy</p>
          </div>
        </div>
      </div>

      {/* Main Content */}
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

          {/* Tab Content */}
          <div className="p-6">
            {activeTab === 'live' && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className={`text-xl font-bold ${currentTheme.dashboard.cards.text}`}>Live Workflow Visualization</h2>
                  <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>
                    3 total runs • 2 successful
                  </div>
                </div>
                
                <div className={`${currentTheme.dashboard.tabs.content} rounded-lg border`} style={{ height: '600px' }}>
                  <WorkflowVisualizer
                    graph={mockGraph}
                    selectedNode={selectedNode}
                    onNodeSelect={handleNodeSelect}
                  />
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
                      </tr>
                    </thead>
                    <tbody className={`${currentTheme.dashboard.cards.background} divide-y divide-gray-200`}>
                      {mockExecutions.map((execution) => (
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
                            {execution.duration.toFixed(2)}s
                          </td>
                          <td className={`px-6 py-4 whitespace-nowrap text-sm ${currentTheme.dashboard.cards.text}`}>
                            {execution.steps}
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
                <h2 className={`text-xl font-bold mb-6 ${currentTheme.dashboard.cards.text}`}>Live Logs</h2>
                <div className="bg-gray-900 rounded-lg p-4 h-96 overflow-y-auto border">
                  <div className="font-mono text-sm">
                    {mockLogs.map((log, index) => (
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
                          [{new Date(log.timestamp).toLocaleTimeString()}]
                        </span>
                        <span className="text-cyan-400 ml-2">[{log.module}]</span>
                        <span className="ml-2">{log.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="px-6 py-6">
        <div className={`${currentTheme.dashboard.cards.background} rounded-lg ${currentTheme.dashboard.cards.shadow} ${currentTheme.dashboard.cards.border} p-6`}>
          <h3 className={`text-lg font-bold mb-4 ${currentTheme.dashboard.cards.text}`}>Statistics</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-3xl font-bold text-blue-600">3</div>
              <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>Total Runs</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold text-green-600">2</div>
              <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>Successful</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold text-red-600">1</div>
              <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>Failed</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold text-purple-600">4.03s</div>
              <div className={`text-sm ${currentTheme.dashboard.cards.text} font-medium`}>Avg Duration</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
