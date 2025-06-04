'use client';

import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  ReactFlow,
  Node,
  Edge,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  ConnectionMode,
  Panel,
  MiniMap,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { WorkflowGraph, FlowNode, FlowEdge, WorkflowStep, LogEntry } from '../types/workflow';
import { Play, Pause, Clock, AlertTriangle, CheckCircle2, Circle, Eye } from 'lucide-react';

// Custom Node Components
const StepNode = ({ data }: { data: any }) => {
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-green-500" />;
      case 'error':
        return <AlertTriangle className="w-4 h-4 text-red-500" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      case 'running':
        return <Play className="w-4 h-4 text-blue-500 animate-pulse" />;
      default:
        return <Circle className="w-4 h-4 text-gray-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success':
        return 'border-green-500 bg-green-50';
      case 'error':
        return 'border-red-500 bg-red-50';
      case 'warning':
        return 'border-yellow-500 bg-yellow-50';
      case 'running':
        return 'border-blue-500 bg-blue-50 shadow-lg';
      default:
        return 'border-gray-300 bg-gray-50';
    }
  };

  return (
    <div className={`px-4 py-3 rounded-lg border-2 ${getStatusColor(data.status)} min-w-[200px] max-w-[300px]`}>
      <div className="flex items-center gap-2 mb-2">
        {getStatusIcon(data.status)}
        <span className="font-medium text-sm">{data.label}</span>
      </div>
      
      <div className="text-xs text-gray-600 space-y-1">
        <div className="flex items-center gap-2">
          <span className="bg-gray-200 px-2 py-1 rounded text-xs">{data.module}</span>
          {data.duration && (
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {data.duration.toFixed(2)}s
            </span>
          )}
        </div>
        
        {data.eventId && (
          <div className="text-xs text-blue-600 font-mono">
            Event: {data.eventId.slice(0, 8)}...
          </div>
        )}
        
        {data.logs && data.logs.length > 0 && (
          <div className="flex items-center gap-1 text-xs">
            <Eye className="w-3 h-3" />
            {data.logs.length} logs
          </div>
        )}
      </div>
    </div>
  );
};

const EventNode = ({ data }: { data: any }) => {
  return (
    <div className="px-4 py-3 rounded-lg border-2 border-purple-500 bg-purple-50 min-w-[150px]">
      <div className="flex items-center gap-2 mb-2">
        <Circle className="w-4 h-4 text-purple-500" />
        <span className="font-medium text-sm">{data.label}</span>
      </div>
      {data.eventId && (
        <div className="text-xs text-purple-600 font-mono">
          {data.eventId.slice(0, 8)}...
        </div>
      )}
    </div>
  );
};

const StartNode = ({ data }: { data: any }) => {
  return (
    <div className="px-4 py-2 rounded-full border-2 border-green-500 bg-green-100">
      <div className="flex items-center gap-2">
        <Play className="w-4 h-4 text-green-600" />
        <span className="font-medium text-sm text-green-700">{data.label}</span>
      </div>
    </div>
  );
};

const EndNode = ({ data }: { data: any }) => {
  const getEndIcon = () => {
    switch (data.status) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-green-600" />;
      case 'error':
        return <AlertTriangle className="w-4 h-4 text-red-600" />;
      default:
        return <Pause className="w-4 h-4 text-gray-600" />;
    }
  };

  const getEndColor = () => {
    switch (data.status) {
      case 'success':
        return 'border-green-500 bg-green-100';
      case 'error':
        return 'border-red-500 bg-red-100';
      default:
        return 'border-gray-400 bg-gray-100';
    }
  };

  return (
    <div className={`px-4 py-2 rounded-full border-2 ${getEndColor()}`}>
      <div className="flex items-center gap-2">
        {getEndIcon()}
        <span className="font-medium text-sm">{data.label}</span>
      </div>
    </div>
  );
};

const nodeTypes = {
  step: StepNode,
  event: EventNode,
  start: StartNode,
  end: EndNode,
};

interface WorkflowVisualizerProps {
  graph?: WorkflowGraph;
  selectedNode?: string;
  onNodeSelect?: (nodeId: string, nodeData: any) => void;
  className?: string;
}

export default function WorkflowVisualizer({ 
  graph, 
  selectedNode, 
  onNodeSelect,
  className = ''
}: WorkflowVisualizerProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isAutoLayoutEnabled, setIsAutoLayoutEnabled] = useState(true);

  // Convert graph data to React Flow format
  useEffect(() => {
    if (!graph) return;

    const flowNodes: Node[] = graph.nodes.map(node => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: node.data,
      selected: selectedNode === node.id,
      style: {
        ...node.style,
        ...(selectedNode === node.id && {
          border: '2px solid #3b82f6',
          boxShadow: '0 0 0 3px rgba(59, 130, 246, 0.1)'
        })
      }
    }));

    const flowEdges: Edge[] = graph.edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: edge.type,
      animated: edge.animated,
      style: edge.style,
      label: edge.label,
      labelStyle: { fontSize: 12, fontWeight: 600 },
      labelBgStyle: { fill: '#ffffff', fillOpacity: 0.8 }
    }));

    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [graph, selectedNode]);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const onNodeClick = useCallback((event: React.MouseEvent, node: Node) => {
    if (onNodeSelect) {
      onNodeSelect(node.id, node.data);
    }
  }, [onNodeSelect]);

  const miniMapNodeColor = useCallback((node: Node) => {
    switch (node.data.status) {
      case 'success':
        return '#10b981';
      case 'error':
        return '#ef4444';
      case 'warning':
        return '#f59e0b';
      case 'running':
        return '#3b82f6';
      default:
        return '#6b7280';
    }
  }, []);

  const fitViewOptions = useMemo(() => ({
    padding: 0.2,
    minZoom: 0.1,
    maxZoom: 1.5,
  }), []);

  return (
    <div className={`h-full w-full relative ${className}`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        nodeTypes={nodeTypes}
        connectionMode={ConnectionMode.Loose}
        fitView
        fitViewOptions={fitViewOptions}
        attributionPosition="bottom-left"
        className="bg-gray-50"
      >
        <Background 
          color="#e5e7eb" 
          gap={20} 
          size={1}
        />
        
        <Controls 
          position="top-left"
          className="bg-white border border-gray-200 rounded-lg shadow-sm"
        />
        
        <MiniMap 
          nodeColor={miniMapNodeColor}
          position="bottom-right"
          className="bg-white border border-gray-200 rounded-lg shadow-sm"
          pannable
          zoomable
        />

        <Panel position="top-right" className="bg-white p-3 rounded-lg shadow-sm border border-gray-200">
          <div className="space-y-2">
            <h3 className="text-sm font-medium text-gray-900">Workflow Status</h3>
            {graph?.run && (
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-gray-600">Run:</span>
                  <span className="font-mono text-blue-600">{graph.run.id.slice(0, 12)}...</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-600">Type:</span>
                  <span className="bg-gray-100 px-2 py-1 rounded">{graph.run.type}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-600">Status:</span>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    graph.run.status === 'success' ? 'bg-green-100 text-green-700' :
                    graph.run.status === 'error' ? 'bg-red-100 text-red-700' :
                    'bg-blue-100 text-blue-700'
                  }`}>
                    {graph.run.status}
                  </span>
                </div>
                {graph.run.duration && (
                  <div className="flex items-center gap-2">
                    <Clock className="w-3 h-3 text-gray-600" />
                    <span>{graph.run.duration.toFixed(2)}s</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
} 