"use client";

import React, { useState } from 'react';
import WorkflowVisualizer from '../components/WorkflowVisualizer';
import { WorkflowGraph } from '../types/workflow';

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
      position: { x: 100, y: 100 },
      data: { 
        label: 'Workflow Start',
        status: 'success',
        module: 'workflow_engine'
      }
    },
    {
      id: 'calendly',
      type: 'step',
      position: { x: 300, y: 100 },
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
      position: { x: 500, y: 100 },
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
      position: { x: 700, y: 100 },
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
      position: { x: 900, y: 100 },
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

export default function Home() {
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [selectedNodeData, setSelectedNodeData] = useState<any>(null);

  const handleNodeSelect = (nodeId: string, nodeData: any) => {
    setSelectedNode(nodeId);
    setSelectedNodeData(nodeData);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow-sm border-b">
        <div className="px-6 py-4">
          <h1 className="text-2xl font-bold text-gray-900">
            🚀 Workflow Visualization Dashboard (Static Test)
          </h1>
          <p className="text-gray-600 mt-1">Calendly Event Processing Pipeline</p>
        </div>
      </div>

      <div className="px-6 py-4">
        <div className="bg-white rounded-lg shadow">
          <div className="p-6">
            <h2 className="text-xl font-semibold mb-6">Live Workflow Visualization</h2>
            
            <div className="bg-gray-50 rounded-lg" style={{ height: '600px' }}>
              <WorkflowVisualizer
                graph={mockGraph}
                selectedNode={selectedNode}
                onNodeSelect={handleNodeSelect}
              />
            </div>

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
        </div>
      </div>
    </div>
  );
}
