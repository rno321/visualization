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
  Handle,
  Position,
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
      {/* Connection handles */}
      <Handle 
        type="target" 
        position={Position.Left}
        style={{
          background: themeKey === 'light' ? '#D1D5DB' : '#6B7280',
          border: `2px solid ${themeKey === 'light' ? '#9CA3AF' : '#4B5563'}`,
          width: 8,
          height: 8
        }}
      />
      <Handle 
        type="source" 
        position={Position.Right}
        style={{
          background: themeKey === 'light' ? '#D1D5DB' : '#6B7280',
          border: `2px solid ${themeKey === 'light' ? '#9CA3AF' : '#4B5563'}`,
          width: 8,
          height: 8
        }}
      />
      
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
  const { theme: currentTheme, currentTheme: themeKey } = useTheme();
  
  return (
    <div className={`px-4 py-3 rounded-lg border-2 border-purple-500 ${currentTheme.workflow.nodes.default} min-w-[150px]`}>
      {/* Connection handles */}
      <Handle 
        type="target" 
        position={Position.Left}
        style={{
          background: themeKey === 'light' ? '#D1D5DB' : '#6B7280',
          border: `2px solid ${themeKey === 'light' ? '#9CA3AF' : '#4B5563'}`,
          width: 8,
          height: 8
        }}
      />
      <Handle 
        type="source" 
        position={Position.Right}
        style={{
          background: themeKey === 'light' ? '#D1D5DB' : '#6B7280',
          border: `2px solid ${themeKey === 'light' ? '#9CA3AF' : '#4B5563'}`,
          width: 8,
          height: 8
        }}
      />
      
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
  const { theme: currentTheme, currentTheme: themeKey } = useTheme();
  
  return (
    <div className={`px-4 py-2 rounded-full border-2 ${currentTheme.workflow.nodes.success}`}>
      {/* Connection handle - only source for start node */}
      <Handle 
        type="source" 
        position={Position.Right}
        style={{
          background: themeKey === 'light' ? '#10B981' : '#10B981',
          border: `2px solid ${themeKey === 'light' ? '#059669' : '#047857'}`,
          width: 8,
          height: 8
        }}
      />
      
      <div className="flex items-center gap-2">
        <Play className="w-4 h-4 text-emerald-400" />
        <span className={`font-semibold text-sm ${currentTheme.workflow.text.primary}`}>{data.label}</span>
      </div>
    </div>
  );
});

const EndNode = memo(({ data }: { data: any }) => {
  const { theme: currentTheme, currentTheme: themeKey } = useTheme();
  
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
      {/* Connection handle - only target for end node */}
      <Handle 
        type="target" 
        position={Position.Left}
        style={{
          background: themeKey === 'light' ? '#10B981' : '#10B981',
          border: `2px solid ${themeKey === 'light' ? '#059669' : '#047857'}`,
          width: 8,
          height: 8
        }}
      />
      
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

    // Calculate linear left-to-right layout
    const calculateLinearLayout = (nodes: any[], edges: any[]) => {
      // Find the start node
      const startNode = nodes.find(n => n.type === 'start');
      if (!startNode) return nodes;

      // Build adjacency map to follow the flow
      const adjacencyMap = new Map<string, string[]>();
      const incomingMap = new Map<string, string[]>();
      
      edges.forEach(edge => {
        if (!adjacencyMap.has(edge.source)) {
          adjacencyMap.set(edge.source, []);
        }
        adjacencyMap.get(edge.source)!.push(edge.target);
        
        if (!incomingMap.has(edge.target)) {
          incomingMap.set(edge.target, []);
        }
        incomingMap.get(edge.target)!.push(edge.source);
      });

      // Perform topological sort to determine order
      const visited = new Set<string>();
      const orderedNodes: string[] = [];
      
      const dfs = (nodeId: string) => {
        if (visited.has(nodeId)) return;
        visited.add(nodeId);
        
        const neighbors = adjacencyMap.get(nodeId) || [];
        neighbors.forEach(neighbor => {
          if (!visited.has(neighbor)) {
            dfs(neighbor);
          }
        });
        
        orderedNodes.unshift(nodeId); // Add to front for correct order
      };

      // Start DFS from the start node
      dfs(startNode.id);
      
      // Add any remaining nodes that weren't reached
      nodes.forEach(node => {
        if (!visited.has(node.id)) {
          orderedNodes.push(node.id);
        }
      });

      // Calculate positions with proper spacing
      const HORIZONTAL_SPACING = 350; // Space between nodes horizontally
      const VERTICAL_CENTER = 200;    // Vertical center line
      const VERTICAL_OFFSET = 100;    // Offset for nodes at same level
      
      const positionedNodes = new Map<string, { x: number; y: number }>();
      
      // Position nodes in linear order
      orderedNodes.forEach((nodeId, index) => {
        const x = 50 + (index * HORIZONTAL_SPACING);
        let y = VERTICAL_CENTER;
        
        // Add slight vertical variation for visual interest
        if (index % 2 === 1) {
          y += 30; // Slight offset for every other node
        }
        
        positionedNodes.set(nodeId, { x, y });
      });

      // Update node positions
      return nodes.map(node => ({
        ...node,
        position: positionedNodes.get(node.id) || node.position
      }));
    };

    // Apply linear layout
    const layoutNodes = calculateLinearLayout(graph.nodes, graph.edges);

    const flowNodes: Node[] = layoutNodes.map(node => ({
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
      type: 'smoothstep', // Use smoothstep for better linear flow
      animated: false,
      style: {
        stroke: themeKey === 'light' ? '#6B7280' : '#9CA3AF',
        strokeWidth: 2,
        strokeDasharray: '0',
        ...edge.style
      },
      markerEnd: {
        type: 'arrowclosed',
        color: themeKey === 'light' ? '#6B7280' : '#9CA3AF',
        strokeWidth: 2,
        width: 12,
        height: 12,
      },
      // Add smooth curve for better visual flow
      pathOptions: {
        offset: 20,
        borderRadius: 10
      }
    }));

    return { nodes: flowNodes, edges: flowEdges };
  }, [graph, selectedNode, themeKey]);

  // Only update when processed graph changes
  useEffect(() => {
    setNodes(processedGraph.nodes);
    setEdges(processedGraph.edges);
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
        // Essential configurations only
        selectNodesOnDrag={false}
        deleteKeyCode={null}
        nodesDraggable={true}
        nodesConnectable={false}
        // Ensure edges are visible with default options
        defaultEdgeOptions={{
          type: 'straight',
          animated: false,
          style: { 
            stroke: themeKey === 'light' ? '#6B7280' : '#9CA3AF', 
            strokeWidth: 2
          },
          markerEnd: { 
            type: 'arrowclosed', 
            color: themeKey === 'light' ? '#6B7280' : '#9CA3AF',
            width: 12,
            height: 12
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