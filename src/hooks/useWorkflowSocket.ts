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

// Module-level singleton to prevent multiple connections during HMR
let globalSocket: Socket | null = null;
let globalIsConnecting = false;
let globalConnectionPromise: Promise<Socket> | null = null;

const createConnection = (serverUrl: string): Promise<Socket> => {
  // If already connecting, return the existing promise
  if (globalConnectionPromise) {
    console.log('🔄 Connection already in progress, reusing...');
    return globalConnectionPromise;
  }

  // If already connected, return resolved promise
  if (globalSocket?.connected) {
    console.log('✅ Already connected, reusing existing connection');
    return Promise.resolve(globalSocket);
  }

  // Create new connection promise
  console.log('🚀 Creating new connection to workflow server...');
  globalIsConnecting = true;

  globalConnectionPromise = new Promise((resolve, reject) => {
    // Clean up any existing socket first
    if (globalSocket) {
      globalSocket.disconnect();
      globalSocket = null;
    }

    const newSocket = io(serverUrl, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 3,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      transports: ['websocket', 'polling'],
      upgrade: true,
      rememberUpgrade: true,
      forceNew: false,
      multiplex: true,
    });

    const connectTimeout = setTimeout(() => {
      console.error('❌ Connection timeout after 20 seconds');
      newSocket.disconnect();
      globalIsConnecting = false;
      globalConnectionPromise = null;
      reject(new Error('Connection timeout - server may not be running on port 8080'));
    }, 20000);

    newSocket.on('connect', () => {
      clearTimeout(connectTimeout);
      console.log('✅ Successfully connected to workflow server');
      globalSocket = newSocket;
      globalIsConnecting = false;
      resolve(newSocket);
    });

    newSocket.on('connect_error', (error: any) => {
      clearTimeout(connectTimeout);
      console.error('❌ Connection failed:', error.message || error.type || 'Unknown error');
      globalIsConnecting = false;
      globalConnectionPromise = null;
      
      // Provide more specific error messages
      let errorMessage = 'Failed to connect to workflow server';
      if (error.message?.includes('ECONNREFUSED') || error.type === 'TransportError') {
        errorMessage = 'Workflow server is not running on port 8080. Please start the server with: node server/index.js';
      } else if (error.message?.includes('timeout')) {
        errorMessage = 'Connection timeout - server is taking too long to respond';
      } else if (error.message?.includes('websocket')) {
        errorMessage = 'WebSocket connection failed - trying fallback connection method';
      }
      
      reject(new Error(errorMessage));
    });

    newSocket.on('disconnect', (reason: any) => {
      console.log('❌ Disconnected:', reason);
      globalSocket = null;
      globalIsConnecting = false;
      globalConnectionPromise = null;
    });

    // Add additional error handling
    newSocket.on('error', (error: any) => {
      console.error('❌ Socket error:', error);
    });

    // Handle transport errors specifically
    newSocket.io.on('error', (error: any) => {
      console.error('❌ Transport error:', error);
    });
  });

  return globalConnectionPromise;
};

export function useWorkflowSocket(serverUrl: string = 'http://localhost:8080'): UseWorkflowSocketReturn {
  const [socket, setSocket] = useState<Socket | null>(globalSocket);
  const [isConnected, setIsConnected] = useState(false);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [currentGraph, setCurrentGraph] = useState<WorkflowGraph | null>(null);
  const [recentLogs, setRecentLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const healthCheckIntervalRef = useRef<NodeJS.Timeout>();
  const hasRequestedInitialGraph = useRef(false);
  const isInitialized = useRef(false);

  // Health check function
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
      
      return true;
    } catch (err) {
      console.log('❌ Health check failed - server not available');
      setError('Backend server is not responding');
      setIsConnected(false);
      return false;
    }
  }, [serverUrl]);

  // Connect function
  const connect = useCallback(async () => {
    if (isInitialized.current) {
      console.log('🛑 Already initialized, skipping connection attempt');
      return;
    }

    try {
      setError(null);
      const newSocket = await createConnection(serverUrl);
      setSocket(newSocket);
      setIsConnected(true);
      isInitialized.current = true;

      // Set up event listeners
      newSocket.on('disconnect', (reason: string) => {
        console.log('❌ Socket disconnected:', reason);
        setIsConnected(false);
        setCurrentGraph(null);
        isInitialized.current = false;
        
        if (healthCheckIntervalRef.current) {
          clearInterval(healthCheckIntervalRef.current);
        }
      });

      newSocket.on('dashboard_data', (data: DashboardData) => {
        console.log('📊 Dashboard data received');
        setDashboardData(data);
        setError(null);
        
        if (data.recentLogs) {
          setRecentLogs(data.recentLogs);
        }

        if (data.recentRuns && data.recentRuns.length > 0 && !hasRequestedInitialGraph.current) {
          const latestRun = data.recentRuns[0];
          console.log('🔍 Auto-requesting graph for latest run:', latestRun.id);
          newSocket.emit('get_run_graph', latestRun.id);
          hasRequestedInitialGraph.current = true;
        }
      });

      newSocket.on('new_log', (logEntry: LogEntry) => {
        setRecentLogs((prev: LogEntry[]) => [logEntry, ...prev.slice(0, 49)]);
      });

      newSocket.on('run_updated', (run: WorkflowRun) => {
        setDashboardData((prev: DashboardData | null) => {
          if (!prev) return null;
          return {
            ...prev,
            currentRun: run.status === 'running' ? run : prev.currentRun,
            recentRuns: prev.recentRuns.map((r: WorkflowRun) => r.id === run.id ? run : r)
          };
        });
      });

      newSocket.on('graph_updated', ({ runId, graph }: { runId: string, graph: WorkflowGraph }) => {
        console.log('📈 Graph updated for run:', runId);
        setCurrentGraph(graph);
      });

      newSocket.on('run_graph', ({ runId, graph }: { runId: string, graph: WorkflowGraph }) => {
        console.log('📈 Run graph received:', runId);
        setCurrentGraph(graph);
      });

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

      // Start health checks
      healthCheckIntervalRef.current = setInterval(performHealthCheck, 30000);

    } catch (error) {
      console.error('❌ Failed to connect:', error);
      setError('Failed to connect to workflow server. Please check if the server is running on port 8080.');
      setIsConnected(false);
      isInitialized.current = false;
    }
  }, [serverUrl, performHealthCheck]);

  const disconnect = useCallback(() => {
    console.log('🔌 Disconnecting...');
    
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    
    if (healthCheckIntervalRef.current) {
      clearInterval(healthCheckIntervalRef.current);
    }
    
    if (globalSocket) {
      globalSocket.disconnect();
      globalSocket = null;
    }
    
    setSocket(null);
    setIsConnected(false);
    setDashboardData(null);
    setCurrentGraph(null);
    isInitialized.current = false;
    globalConnectionPromise = null;
  }, []);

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
      isInitialized.current = false; // Reset initialization flag
      connect();
    }
  }, [socket, connect]);

  // Initialize connection only once
  useEffect(() => {
    // If we already have a global socket that's connected, use it
    if (globalSocket?.connected && !isInitialized.current) {
      console.log('🔄 Reusing existing global connection');
      setSocket(globalSocket);
      setIsConnected(true);
      isInitialized.current = true;
      return;
    }

    // Otherwise, create new connection
    if (!isInitialized.current) {
      connect();
    }

    // Cleanup function
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (healthCheckIntervalRef.current) {
        clearInterval(healthCheckIntervalRef.current);
      }
      // Don't disconnect global socket on component unmount during development
      // Only clean up local state
      setSocket(null);
      setIsConnected(false);
      isInitialized.current = false;
    };
  }, []); // Empty dependency array - run only once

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