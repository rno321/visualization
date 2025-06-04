'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { WorkflowRun, WorkflowGraph, LogEntry, DashboardData, LogStreamEvent } from '../types/workflow';

interface UseWorkflowSocketReturn {
  socket: Socket | null;
  isConnected: boolean;
  dashboardData: DashboardData | null;
  currentGraph: WorkflowGraph | null;
  recentLogs: LogEntry[];
  error: string | null;
  requestRunGraph: (runId: string) => void;
  requestRunDetails: (runId: string) => void;
  refreshDashboard: () => void;
}

export function useWorkflowSocket(serverUrl: string = 'http://localhost:8080'): UseWorkflowSocketReturn {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [currentGraph, setCurrentGraph] = useState<WorkflowGraph | null>(null);
  const [recentLogs, setRecentLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const maxReconnectAttempts = 5;
  const reconnectAttempts = useRef(0);
  const hasRequestedInitialGraph = useRef(false);

  const connect = useCallback(() => {
    if (socket?.connected) return;

    console.log('Connecting to workflow server...');
    
    const newSocket = io(serverUrl, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: maxReconnectAttempts,
      reconnectionDelay: 1000,
      timeout: 5000,
    });

    newSocket.on('connect', () => {
      console.log('✅ Connected to workflow server');
      setIsConnected(true);
      setError(null);
      reconnectAttempts.current = 0;
      hasRequestedInitialGraph.current = false; // Reset on new connection
    });

    newSocket.on('disconnect', (reason) => {
      console.log('❌ Disconnected from workflow server:', reason);
      setIsConnected(false);
      
      if (reason === 'io server disconnect') {
        // Server initiated disconnect, try to reconnect
        reconnectAttempts.current++;
        if (reconnectAttempts.current < maxReconnectAttempts) {
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, 2000 * reconnectAttempts.current);
        } else {
          setError('Unable to connect to workflow server after multiple attempts');
        }
      }
    });

    newSocket.on('connect_error', (error) => {
      console.error('Connection error:', error);
      setError('Failed to connect to workflow server');
      setIsConnected(false);
    });

    // Dashboard data updates
    newSocket.on('dashboard_data', (data: DashboardData) => {
      console.log('📊 Dashboard data received:', data);
      setDashboardData(data);
      
      // Update recent logs
      if (data.recentLogs) {
        setRecentLogs(data.recentLogs);
      }

      // Auto-request graph for the most recent run if we haven't already
      if (data.recentRuns && data.recentRuns.length > 0 && !hasRequestedInitialGraph.current) {
        const latestRun = data.recentRuns[0];
        console.log('🔍 Auto-requesting graph for latest run:', latestRun.id);
        newSocket.emit('get_run_graph', latestRun.id);
        hasRequestedInitialGraph.current = true;
      }
    });

    // Real-time log updates
    newSocket.on('new_log', (logEntry: LogEntry) => {
      console.log('📝 New log:', logEntry);
      setRecentLogs(prev => [logEntry, ...prev.slice(0, 49)]); // Keep last 50 logs
    });

    // Workflow run updates
    newSocket.on('run_updated', (run: WorkflowRun) => {
      console.log('🔄 Run updated:', run.id);
      setDashboardData(prev => {
        if (!prev) return null;
        
        return {
          ...prev,
          currentRun: run.status === 'running' ? run : prev.currentRun,
          recentRuns: prev.recentRuns.map(r => r.id === run.id ? run : r)
        };
      });
    });

    // Graph updates
    newSocket.on('graph_updated', ({ runId, graph }: { runId: string, graph: WorkflowGraph }) => {
      console.log('📈 Graph updated for run:', runId);
      setCurrentGraph(graph);
    });

    // Run graph response
    newSocket.on('run_graph', ({ runId, graph }: { runId: string, graph: WorkflowGraph }) => {
      console.log('📈 Run graph received:', runId);
      setCurrentGraph(graph);
    });

    // Run details response
    newSocket.on('run_details', ({ runId, run }: { runId: string, run: WorkflowRun }) => {
      console.log('📋 Run details received:', runId);
      setDashboardData(prev => {
        if (!prev) return null;
        
        return {
          ...prev,
          recentRuns: prev.recentRuns.map(r => r.id === runId ? run : r)
        };
      });
    });

    setSocket(newSocket);
  }, [serverUrl]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    
    if (socket) {
      socket.disconnect();
      setSocket(null);
    }
    
    setIsConnected(false);
  }, [socket]);

  const requestRunGraph = useCallback((runId: string) => {
    if (socket?.connected) {
      console.log('🔍 Requesting graph for run:', runId);
      socket.emit('get_run_graph', runId);
    }
  }, [socket]);

  const requestRunDetails = useCallback((runId: string) => {
    if (socket?.connected) {
      console.log('🔍 Requesting details for run:', runId);
      socket.emit('get_run_details', runId);
    }
  }, [socket]);

  const refreshDashboard = useCallback(() => {
    if (socket?.connected) {
      console.log('🔄 Refreshing dashboard');
      socket.emit('get_dashboard');
    }
  }, [socket]);

  // Initialize connection
  useEffect(() => {
    connect();
    
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (socket) {
        socket.disconnect();
      }
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, []);

  return {
    socket,
    isConnected,
    dashboardData,
    currentGraph,
    recentLogs,
    error,
    requestRunGraph,
    requestRunDetails,
    refreshDashboard,
  };
} 