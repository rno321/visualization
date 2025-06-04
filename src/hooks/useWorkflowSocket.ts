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
  const healthCheckIntervalRef = useRef<NodeJS.Timeout>();
  const maxReconnectAttempts = 5;
  const reconnectAttempts = useRef(0);
  const hasRequestedInitialGraph = useRef(false);

  // Health check function to verify server is responsive
  const performHealthCheck = useCallback(async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      
      const response = await fetch(`${serverUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        throw new Error(`Server responded with status: ${response.status}`);
      }
      
      const data = await response.json();
      console.log('✅ Health check passed:', data);
      
      // If health check passes but socket isn't connected, try to reconnect
      if (!socket?.connected) {
        console.log('Health check passed but socket disconnected, attempting reconnection...');
        connect();
      }
      
      return true;
    } catch (err) {
      console.error('❌ Health check failed:', err);
      setError('Backend server is not responding');
      setIsConnected(false);
      setDashboardData(null);
      return false;
    }
  }, [serverUrl, socket]);

  // Start periodic health checks
  const startHealthCheck = useCallback(() => {
    // Clear existing interval
    if (healthCheckIntervalRef.current) {
      clearInterval(healthCheckIntervalRef.current);
    }
    
    // Perform initial health check
    performHealthCheck();
    
    // Set up periodic health checks every 10 seconds
    healthCheckIntervalRef.current = setInterval(() => {
      performHealthCheck();
    }, 10000);
  }, [performHealthCheck]);

  const connect = useCallback(() => {
    if (socket?.connected) return;

    console.log('Connecting to workflow server...');
    
    const newSocket = io(serverUrl, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: maxReconnectAttempts,
      reconnectionDelay: 1000,
      timeout: 5000,
      forceNew: true, // Force a new connection to clear any stale state
    });

    newSocket.on('connect', () => {
      console.log('✅ Connected to workflow server');
      setIsConnected(true);
      setError(null);
      reconnectAttempts.current = 0;
      hasRequestedInitialGraph.current = false;
      
      // Start health checks once connected
      startHealthCheck();
    });

    newSocket.on('disconnect', (reason: string) => {
      console.log('❌ Disconnected from workflow server:', reason);
      setIsConnected(false);
      setCurrentGraph(null);
      
      // Clear health check interval on disconnect
      if (healthCheckIntervalRef.current) {
        clearInterval(healthCheckIntervalRef.current);
      }
      
      if (reason === 'io server disconnect' || reason === 'transport close') {
        // Server initiated disconnect or transport error
        setError('Connection to workflow server lost');
        reconnectAttempts.current++;
        
        if (reconnectAttempts.current < maxReconnectAttempts) {
          const delay = Math.min(2000 * reconnectAttempts.current, 10000);
          console.log(`Attempting reconnection in ${delay}ms (attempt ${reconnectAttempts.current}/${maxReconnectAttempts})`);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, delay);
        } else {
          setError('Unable to connect to workflow server after multiple attempts. Please check if the server is running.');
        }
      }
    });

    newSocket.on('connect_error', (error: Error) => {
      console.error('Connection error:', error);
      setError('Failed to connect to workflow server. Please check if the server is running on port 8080.');
      setIsConnected(false);
      setDashboardData(null);
      setCurrentGraph(null);
      
      // Increment reconnect attempts on connection error
      reconnectAttempts.current++;
      
      if (reconnectAttempts.current >= maxReconnectAttempts) {
        setError('Unable to connect to workflow server. Please verify the server is running and accessible.');
      }
    });

    // Dashboard data updates
    newSocket.on('dashboard_data', (data: DashboardData) => {
      console.log('📊 Dashboard data received:', data);
      setDashboardData(data);
      setError(null); // Clear any previous errors when we receive data
      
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
      setRecentLogs((prev: LogEntry[]) => [logEntry, ...prev.slice(0, 49)]); // Keep last 50 logs
    });

    // Workflow run updates
    newSocket.on('run_updated', (run: WorkflowRun) => {
      console.log('🔄 Run updated:', run.id);
      setDashboardData((prev: DashboardData | null) => {
        if (!prev) return null;
        
        return {
          ...prev,
          currentRun: run.status === 'running' ? run : prev.currentRun,
          recentRuns: prev.recentRuns.map((r: WorkflowRun) => r.id === run.id ? run : r)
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
      setDashboardData((prev: DashboardData | null) => {
        if (!prev) return null;
        
        return {
          ...prev,
          recentRuns: prev.recentRuns.map((r: WorkflowRun) => r.id === runId ? run : r)
        };
      });
    });

    setSocket(newSocket);
  }, [serverUrl, startHealthCheck]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    
    if (healthCheckIntervalRef.current) {
      clearInterval(healthCheckIntervalRef.current);
    }
    
    if (socket) {
      socket.disconnect();
      setSocket(null);
    }
    
    setIsConnected(false);
    setDashboardData(null);
    setCurrentGraph(null);
  }, [socket]);

  const requestRunGraph = useCallback((runId: string) => {
    if (socket?.connected) {
      console.log('🔍 Requesting graph for run:', runId);
      socket.emit('get_run_graph', runId);
    } else {
      setError('Cannot request graph: not connected to server');
    }
  }, [socket]);

  const requestRunDetails = useCallback((runId: string) => {
    if (socket?.connected) {
      console.log('🔍 Requesting details for run:', runId);
      socket.emit('get_run_details', runId);
    } else {
      setError('Cannot request run details: not connected to server');
    }
  }, [socket]);

  const refreshDashboard = useCallback(() => {
    if (socket?.connected) {
      console.log('🔄 Refreshing dashboard');
      socket.emit('get_dashboard');
    } else {
      console.log('🔄 Not connected, attempting to reconnect...');
      setError(null);
      reconnectAttempts.current = 0; // Reset attempts for manual refresh
      connect();
    }
  }, [socket, connect]);

  // Initialize connection
  useEffect(() => {
    connect();
    
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (healthCheckIntervalRef.current) {
        clearInterval(healthCheckIntervalRef.current);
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
      if (healthCheckIntervalRef.current) {
        clearInterval(healthCheckIntervalRef.current);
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