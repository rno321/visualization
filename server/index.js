const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');
const LogParser = require('./logParser');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Initialize log parser
const logParser = new LogParser();

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files
app.use(express.static(path.join(__dirname, '../public')));

// API Routes
app.get('/api/dashboard', (req, res) => {
  try {
    const dashboardData = logParser.getDashboardData();
    res.json(dashboardData);
  } catch (error) {
    console.error('Error getting dashboard data:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/runs', (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const runs = logParser.getRecentRuns(limit);
    res.json(runs);
  } catch (error) {
    console.error('Error getting runs:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/runs/:runId', (req, res) => {
  try {
    const { runId } = req.params;
    const run = logParser.workflowRuns.get(runId);
    
    if (!run) {
      return res.status(404).json({ error: 'Run not found' });
    }
    
    res.json(run);
  } catch (error) {
    console.error('Error getting run:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/runs/:runId/graph', (req, res) => {
  try {
    const { runId } = req.params;
    const graph = logParser.buildWorkflowGraph(runId);
    
    if (!graph) {
      return res.status(404).json({ error: 'Run not found' });
    }
    
    res.json(graph);
  } catch (error) {
    console.error('Error building graph:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/stats', (req, res) => {
  try {
    res.json(logParser.stats);
  } catch (error) {
    console.error('Error getting stats:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  // Send initial dashboard data
  socket.emit('dashboard_data', logParser.getDashboardData());

  // Handle client requests
  socket.on('get_dashboard', () => {
    socket.emit('dashboard_data', logParser.getDashboardData());
  });

  socket.on('get_run_graph', (runId) => {
    const graph = logParser.buildWorkflowGraph(runId);
    socket.emit('run_graph', { runId, graph });
  });

  socket.on('get_run_details', (runId) => {
    const run = logParser.workflowRuns.get(runId);
    socket.emit('run_details', { runId, run });
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Log file monitoring
class LogMonitor {
  constructor(logParser, io) {
    this.logParser = logParser;
    this.io = io;
    this.logFiles = new Set();
    this.tailPositions = new Map(); // Track file positions for tailing
    this.watcher = null;
  }

  start() {
    // Look for log files in common locations
    const logPaths = [
      '../logs.txt',
      '../app.log',
      '../workflow.log',
      './logs.txt',
      './app.log',
      './workflow.log',
      '../../logs.txt',
      '../../app.log'
    ];

    // Add any existing log files
    logPaths.forEach(logPath => {
      const fullPath = path.resolve(__dirname, logPath);
      if (fs.existsSync(fullPath)) {
        this.addLogFile(fullPath);
      }
    });

    // Watch for new log files
    this.watcher = chokidar.watch(['../*.log', '../*.txt', './*.log', './*.txt'], {
      ignored: /node_modules/,
      persistent: true
    });

    this.watcher
      .on('add', (filePath) => {
        console.log('New log file detected:', filePath);
        this.addLogFile(path.resolve(filePath));
      })
      .on('change', (filePath) => {
        this.handleLogFileChange(path.resolve(filePath));
      });

    console.log('Log monitor started');
  }

  addLogFile(filePath) {
    if (this.logFiles.has(filePath)) return;

    console.log('Adding log file:', filePath);
    this.logFiles.add(filePath);

    // Initialize tail position
    try {
      const stats = fs.statSync(filePath);
      this.tailPositions.set(filePath, stats.size);

      // Process existing content
      this.processExistingLogs(filePath);
    } catch (error) {
      console.error('Error adding log file:', error);
    }
  }

  processExistingLogs(filePath) {
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      const lines = content.split('\n').filter(line => line.trim());
      
      console.log(`Processing ${lines.length} existing log lines from ${filePath}`);
      
      lines.forEach(line => {
        this.processLogLine(line);
      });

      // Broadcast initial data
      this.io.emit('dashboard_data', this.logParser.getDashboardData());
    } catch (error) {
      console.error('Error processing existing logs:', error);
    }
  }

  handleLogFileChange(filePath) {
    try {
      const stats = fs.statSync(filePath);
      const lastPosition = this.tailPositions.get(filePath) || 0;
      
      if (stats.size > lastPosition) {
        const stream = fs.createReadStream(filePath, {
          start: lastPosition,
          encoding: 'utf8'
        });

        let buffer = '';
        stream.on('data', (data) => {
          buffer += data;
          const lines = buffer.split('\n');
          buffer = lines.pop() || ''; // Keep incomplete line in buffer

          lines.forEach(line => {
            if (line.trim()) {
              this.processLogLine(line);
            }
          });
        });

        stream.on('end', () => {
          this.tailPositions.set(filePath, stats.size);
        });
      }
    } catch (error) {
      console.error('Error handling log file change:', error);
    }
  }

  processLogLine(line) {
    const logEntry = this.logParser.parseLogLine(line);
    if (!logEntry) return;

    const updatedRun = this.logParser.processLogEntry(logEntry);
    
    // Emit real-time updates
    this.io.emit('new_log', logEntry);
    
    if (updatedRun) {
      this.io.emit('run_updated', updatedRun);
      
      // Build and emit updated graph for current run
      const graph = this.logParser.buildWorkflowGraph(updatedRun.id);
      if (graph) {
        this.io.emit('graph_updated', { runId: updatedRun.id, graph });
      }
    }

    // Emit dashboard updates periodically
    if (Math.random() < 0.1) { // 10% chance to reduce frequency
      this.io.emit('dashboard_data', this.logParser.getDashboardData());
    }
  }

  stop() {
    if (this.watcher) {
      this.watcher.close();
    }
  }
}

// Initialize log monitor
const logMonitor = new LogMonitor(logParser, io);

// Endpoint to manually process log files (for testing)
app.post('/api/process-logs', (req, res) => {
  try {
    const { filePath } = req.body;
    
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(400).json({ error: 'Invalid file path' });
    }

    logMonitor.processExistingLogs(filePath);
    res.json({ message: 'Logs processed successfully' });
  } catch (error) {
    console.error('Error processing logs:', error);
    res.status(500).json({ error: 'Error processing logs' });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    logFiles: Array.from(logMonitor.logFiles),
    totalRuns: logParser.stats.totalRuns
  });
});

// Start server
const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`🚀 Workflow Visualization Server running on port ${PORT}`);
  console.log(`📊 Dashboard: http://localhost:3000`);
  console.log(`🔍 API: http://localhost:${PORT}/api`);
  
  // Start log monitoring
  logMonitor.start();
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...');
  logMonitor.stop();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

module.exports = { app, server, io, logParser, logMonitor }; 