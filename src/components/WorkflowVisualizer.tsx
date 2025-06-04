'use client';

import React, { useCallback, useEffect, useState, useMemo, memo } from 'react';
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
import { WorkflowGraph } from '../types/workflow';
import { Play, Pause, Clock, AlertTriangle, CheckCircle2, Circle, Eye } from 'lucide-react';
import { useTheme } from './ThemeContext';

// Memoize custom node components to prevent unnecessary re-renders
const StepNode = memo(({ data }: { data: any }) => {
  const { theme: currentTheme, currentTheme: themeKey } = useTheme();
  
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-green-500" />;
      case 'error':
        return <AlertTriangle className="w-4 h-4 text-red-500" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      case 'running':
        // Remove continuous animation for better performance
        return <Play className="w-4 h-4 text-blue-500" />;
      default:
        return <Circle className="w-4 h-4 text-gray-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success':
        return currentTheme.workflow.nodes.success;
      case 'error':
        return currentTheme.workflow.nodes.error;
      case 'warning':
        return currentTheme.workflow.nodes.warning;
      case 'running':
        // Remove animated pulse for better performance
        return currentTheme.workflow.nodes.running.replace('animate-pulse', '');
      default:
        return currentTheme.workflow.nodes.default;
    }
  };

  return (
    <div className={`px-4 py-3 rounded-xl border-2 ${getStatusColor(data.status)} min-w-[200px] max-w-[300px]`}>
      <div className="flex items-center gap-2 mb-2">
        {getStatusIcon(data.status)}
        <span className={`font-semibold text-sm ${currentTheme.workflow.text.primary}`}>{data.label}</span>
      </div>
      
      <div className="text-xs space-y-1">
        <div className="flex items-center gap-2">
          <span className="bg-gradient-to-r from-violet-500 to-purple-500 text-white px-2 py-1 rounded-lg text-xs font-medium">{data.module}</span>
          {data.duration && (
            <span className={`flex items-center gap-1 ${currentTheme.workflow.text.accent} font-bold`}>
              <Clock className="w-3 h-3" />
              {data.duration.toFixed(2)}s
            </span>
          )}
        </div>
        
        {data.eventId && (
          <div className={`text-xs ${currentTheme.workflow.text.accent} font-mono font-medium`}>
            Event: {data.eventId.slice(0, 8)}...
          </div>
        )}
        
        {data.logs && data.logs.length > 0 && (
          <div className={`flex items-center gap-1 text-xs ${currentTheme.workflow.text.secondary}`}>
            <Eye className="w-3 h-3" />
            {data.logs.length} logs
          </div>
        )}
      </div>
    </div>
  );
});

const EventNode = memo(({ data }: { data: any }) => {
  const { theme: currentTheme } = useTheme();
  
  return (
    <div className={`px-4 py-3 rounded-lg border-2 border-purple-500 ${currentTheme.workflow.nodes.default} min-w-[150px]`}>
      <div className="flex items-center gap-2 mb-2">
        <Circle className="w-4 h-4 text-purple-500" />
        <span className={`font-medium text-sm ${currentTheme.workflow.text.primary}`}>{data.label}</span>
      </div>
      {data.eventId && (
        <div className={`text-xs ${currentTheme.workflow.text.accent} font-mono`}>
          {data.eventId.slice(0, 8)}...
        </div>
      )}
    </div>
  );
});

const StartNode = memo(({ data }: { data: any }) => {
  const { theme: currentTheme } = useTheme();
  
  return (
    <div className={`px-4 py-2 rounded-full border-2 ${currentTheme.workflow.nodes.success}`}>
      <div className="flex items-center gap-2">
        <Play className="w-4 h-4 text-emerald-400" />
        <span className={`font-semibold text-sm ${currentTheme.workflow.text.primary}`}>{data.label}</span>
      </div>
    </div>
  );
});

const EndNode = memo(({ data }: { data: any }) => {
  const { theme: currentTheme } = useTheme();
  
  const getEndIcon = () => {
    switch (data.status) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
      case 'error':
        return <AlertTriangle className="w-4 h-4 text-red-400" />;
      default:
        return <Pause className="w-4 h-4 text-gray-400" />;
    }
  };

  const getEndColor = () => {
    switch (data.status) {
      case 'success':
        return currentTheme.workflow.nodes.success;
      case 'error':
        return currentTheme.workflow.nodes.error;
      default:
        return currentTheme.workflow.nodes.default;
    }
  };

  return (
    <div className={`px-4 py-2 rounded-full border-2 ${getEndColor()}`}>
      <div className="flex items-center gap-2">
        {getEndIcon()}
        <span className={`font-semibold text-sm ${currentTheme.workflow.text.primary}`}>{data.label}</span>
      </div>
    </div>
  );
});

// Memoize node types to prevent recreation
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

const WorkflowVisualizer = memo(function WorkflowVisualizer({ 
  graph, 
  selectedNode, 
  onNodeSelect,
  className = ''
}: WorkflowVisualizerProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isAutoLayoutEnabled, setIsAutoLayoutEnabled] = useState(true);
  const { theme: currentTheme, currentTheme: themeKey } = useTheme();

  // Memoize graph processing to prevent unnecessary recalculations
  const processedGraph = useMemo(() => {
    if (!graph) return { nodes: [], edges: [] };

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
      type: 'default', // Force default type
      animated: true,
      style: {
        stroke: '#10B981', // Bright green
        strokeWidth: 4,
        strokeDasharray: '0', // Solid line
        ...edge.style
      },
      markerEnd: {
        type: 'arrowclosed',
        color: '#10B981', // Bright green arrow
        strokeWidth: 4,
        width: 20,
        height: 20,
      },
      label: edge.label,
      labelStyle: { 
        fontSize: 12, 
        fontWeight: 600,
        fill: '#374151',
        background: '#ffffff',
        padding: '4px',
        borderRadius: '4px'
      },
      labelBgStyle: { 
        fill: '#ffffff', 
        fillOpacity: 1,
        rx: 4,
        ry: 4,
        stroke: '#10B981',
        strokeWidth: 1
      }
    }));

    console.log('Processing graph:', { 
      nodeCount: flowNodes.length, 
      edgeCount: flowEdges.length,
      edges: flowEdges 
    });

    return { nodes: flowNodes, edges: flowEdges };
  }, [graph, selectedNode, themeKey]);

  // Only update when processed graph changes
  useEffect(() => {
    setNodes(processedGraph.nodes);
    setEdges(processedGraph.edges);
    console.log('Setting edges:', processedGraph.edges);
  }, [processedGraph, setNodes, setEdges]);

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

  // Determine React Flow color mode based on current theme
  const colorMode = useMemo(() => {
    return themeKey === 'light' ? 'light' : 'dark';
  }, [themeKey]);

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
        className={currentTheme.workflow.background}
        colorMode={colorMode}
        // Performance optimizations
        selectNodesOnDrag={false}
        deleteKeyCode={null}
        // Force edge rendering
        edgesUpdatable={false}
        nodesDraggable={true}
        nodesConnectable={false}
        elementsSelectable={true}
        // Ensure edges are visible
        defaultEdgeOptions={{
          type: 'default',
          animated: true,
          style: { 
            stroke: '#10B981', 
            strokeWidth: 4,
            strokeDasharray: '0'
          },
          markerEnd: { 
            type: 'arrowclosed', 
            color: '#10B981'
          }
        }}
      >
        <Background 
          color={currentTheme.workflow.gridColor} 
          gap={20} 
          size={1}
          className="opacity-50"
        />
        
        <Controls 
          position="top-left"
          showZoom={true}
          showFitView={true}
          showInteractive={true}
        />
        
        <MiniMap 
          nodeColor={miniMapNodeColor}
          position="bottom-right"
          pannable
          zoomable
          nodeStrokeWidth={2}
        />

        <Panel position="top-right" className={`${currentTheme.workflow.panel.background} p-4 rounded-lg shadow-xl ${currentTheme.workflow.panel.border}`}>
          <div className="space-y-3">
            <h3 className={`text-sm font-bold ${currentTheme.workflow.text.primary} flex items-center gap-2`}>
              {/* Remove pulsing animation for better performance */}
              <div className="w-2 h-2 bg-cyan-400 rounded-full"></div>
              Workflow Status
            </h3>
            {graph?.run && (
              <div className="space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className={`${currentTheme.workflow.text.secondary} font-medium`}>Run:</span>
                  <span className={`font-mono ${currentTheme.workflow.text.accent} bg-gray-800 px-2 py-1 rounded`}>{graph.run.id.slice(0, 12)}...</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`${currentTheme.workflow.text.secondary} font-medium`}>Type:</span>
                  <span className="bg-gradient-to-r from-violet-500 to-purple-500 text-white px-2 py-1 rounded text-xs font-medium">{graph.run.type}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`${currentTheme.workflow.text.secondary} font-medium`}>Status:</span>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    graph.run.status === 'success' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                    graph.run.status === 'error' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
                    'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  }`}>
                    {graph.run.status}
                  </span>
                </div>
                {graph.run.duration && (
                  <div className="flex items-center gap-2">
                    <Clock className="w-3 h-3 text-cyan-400" />
                    <span className={`${currentTheme.workflow.text.accent} font-bold`}>{graph.run.duration.toFixed(2)}s</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
});

export default WorkflowVisualizer; 