const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');
const GenericLogParser = require('./GenericLogParser');

// Load configuration
const configPath = path.join(__dirname, '../config/workflow.config.json');
let config;
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  console.log(`📋 Loaded configuration for: ${config.current_workflow}`);
} catch (error) {
  console.error('❌ Failed to load configuration:', error);
  process.exit(1);
}

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: config.server.cors_origin,
    methods: ["GET", "POST"]
  }
});

// Initialize generic log parser with current workflow schema
const currentWorkflow = config.available_workflows[config.current_workflow];
if (!currentWorkflow) {
  console.error(`❌ Workflow '${config.current_workflow}' not found in configuration`);
  process.exit(1);
}

const schemaPath = path.resolve(__dirname, '..', currentWorkflow.schema_path);
let logParser;

try {
  logParser = new GenericLogParser(schemaPath);
  console.log(`✅ Initialized parser for: ${currentWorkflow.name}`);
} catch (error) {
  console.error('❌ Failed to initialize log parser:', error);
  process.exit(1);
}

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

app.get('/api/workflows', (req, res) => {
  try {
    res.json({
      current: config.current_workflow,
      available: config.available_workflows,
      schema: logParser.getWorkflowSchema()
    });
  } catch (error) {
    console.error('Error getting workflow info:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/workflow/switch', (req, res) => {
  try {
    const { workflowId } = req.body;
    
    if (!config.available_workflows[workflowId]) {
      return res.status(404).json({ error: 'Workflow not found' });
    }

    // Update configuration
    config.current_workflow = workflowId;
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

    // Restart log monitor with new schema
    const newWorkflow = config.available_workflows[workflowId];
    const newSchemaPath = path.resolve(__dirname, '..', newWorkflow.schema_path);
    
    // Stop current monitoring
    if (global.logMonitor) {
      global.logMonitor.stop();
    }

    // Initialize new parser
    logParser = new GenericLogParser(newSchemaPath);
    
    // Start new monitoring
    global.logMonitor = new LogMonitor(logParser, io, logParser.getWorkflowSchema());
    global.logMonitor.start();

    console.log(`🔄 Switched to workflow: ${newWorkflow.name}`);
    
    res.json({ 
      message: 'Workflow switched successfully',
      current: workflowId,
      name: newWorkflow.name
    });
  } catch (error) {
    console.error('Error switching workflow:', error);
    res.status(500).json({ error: 'Failed to switch workflow' });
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

  socket.on('get_workflow_info', () => {
    socket.emit('workflow_info', {
      current: config.current_workflow,
      available: config.available_workflows,
      schema: logParser.getWorkflowSchema()
    });
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Enhanced Log Monitor that uses schema configuration
class LogMonitor {
  constructor(logParser, io, schema) {
    this.logParser = logParser;
    this.io = io;
    this.schema = schema;
    this.logFiles = new Set();
    this.tailPositions = new Map();
    this.watcher = null;
    
    // Add throttling for performance
    this.updateThrottles = new Map();
    this.batchedUpdates = {
      logs: [],
      runs: new Set(),
      lastDashboardUpdate: 0
    };
    
    // Start batched update timer based on schema settings
    const updateInterval = this.schema.workflow_settings?.real_time?.update_interval || 500;
    this.startBatchedUpdates(updateInterval);
  }

  startBatchedUpdates(interval) {
    setInterval(() => {
      this.flushBatchedUpdates();
    }, interval);
  }

  flushBatchedUpdates() {
    // Send batched log updates
    if (this.batchedUpdates.logs.length > 0) {
      this.io.emit('new_logs_batch', this.batchedUpdates.logs);
      this.batchedUpdates.logs = [];
    }

    // Send batched run updates
    if (this.batchedUpdates.runs.size > 0) {
      const runs = Array.from(this.batchedUpdates.runs).map(runId => {
        const run = this.logParser.workflowRuns.get(runId);
        const graph = this.logParser.buildWorkflowGraph(runId);
        return { runId, run, graph };
      });
      this.io.emit('runs_batch_updated', runs);
      this.batchedUpdates.runs.clear();
    }

    // Send dashboard updates max once per second
    const now = Date.now();
    if (now - this.batchedUpdates.lastDashboardUpdate > 1000) {
      this.io.emit('dashboard_data', this.logParser.getDashboardData());
      this.batchedUpdates.lastDashboardUpdate = now;
    }
  }

  start() {
    console.log(`🔍 Starting log monitor for: ${this.schema.metadata.name}`);
    
    // Get log sources from schema
    const logSources = this.schema.log_sources || [];
    
    if (logSources.length === 0) {
      console.warn('⚠️ No log sources defined in schema');
      return;
    }

    // Add log files from schema configuration
    logSources.forEach(source => {
      const fullPath = path.resolve(__dirname, source.path);
      if (fs.existsSync(fullPath)) {
        this.addLogFile(fullPath);
      } else if (!source.optional) {
        console.warn(`⚠️ Required log file not found: ${source.path}`);
      }
    });

    // Watch for new log files based on schema patterns
    const watchPatterns = logSources.map(source => source.path);
    this.watcher = chokidar.watch(watchPatterns, {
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
    
    // Batch updates instead of emitting immediately
    const maxLogs = this.schema.workflow_settings?.real_time?.max_logs_display || 100;
    this.batchedUpdates.logs.push(logEntry);
    if (this.batchedUpdates.logs.length > maxLogs) {
      this.batchedUpdates.logs = this.batchedUpdates.logs.slice(-maxLogs);
    }
    
    if (updatedRun) {
      this.batchedUpdates.runs.add(updatedRun.id);
    }
  }

  stop() {
    if (this.watcher) {
      this.watcher.close();
    }
    console.log('Log monitor stopped');
  }
}

// Initialize log monitor
const logMonitor = new LogMonitor(logParser, io, logParser.getWorkflowSchema());
global.logMonitor = logMonitor; // Store globally for workflow switching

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
    workflow: {
      current: config.current_workflow,
      name: currentWorkflow.name,
      schema_version: logParser.getWorkflowSchema().metadata?.version || '1.0.0'
    },
    logFiles: Array.from(logMonitor.logFiles),
    totalRuns: logParser.stats.totalRuns
  });
});

// Start server
const PORT = config.server.port || 8080;
server.listen(PORT, () => {
  console.log(`🚀 Generic Workflow Visualization Server running on port ${PORT}`);
  console.log(`📊 Dashboard: ${config.server.cors_origin}`);
  console.log(`🔍 API: http://localhost:${PORT}/api`);
  console.log(`📋 Current Workflow: ${currentWorkflow.name}`);
  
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