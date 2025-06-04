const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

class GenericLogParser {
  constructor(schemaPath) {
    this.schemaPath = schemaPath;
    this.schema = null;
    this.workflowRuns = new Map();
    this.stats = {
      totalRuns: 0,
      successfulRuns: 0,
      failedRuns: 0,
      totalEvents: 0,
      errorRate: 0,
      averageDuration: 0,
      lastRunTime: null
    };
    this.serviceStatus = {};
    
    this.loadSchema();
    this.initializeServiceStatus();
  }

  loadSchema() {
    try {
      const schemaContent = fs.readFileSync(this.schemaPath, 'utf8');
      this.schema = yaml.load(schemaContent);
      console.log(`📋 Loaded workflow schema: ${this.schema.metadata.name}`);
    } catch (error) {
      console.error('❌ Failed to load workflow schema:', error);
      throw error;
    }
  }

  initializeServiceStatus() {
    if (this.schema.services) {
      Object.keys(this.schema.services).forEach(serviceKey => {
        this.serviceStatus[serviceKey] = 'healthy';
      });
    }
  }

  parseLogLine(line) {
    if (!this.schema || !this.schema.log_parsing) return null;

    const patterns = this.schema.log_parsing.patterns;
    
    // Try structured pattern first
    if (patterns.structured) {
      const match = line.match(new RegExp(patterns.structured.regex));
      if (match) {
        return this.extractLogData(match, patterns.structured.groups, line);
      }
    }

    // Fall back to simple pattern
    if (patterns.simple) {
      const match = line.match(new RegExp(patterns.simple.regex));
      if (match) {
        return this.extractLogData(match, patterns.simple.groups, line);
      }
    }

    return null;
  }

  extractLogData(match, groups, rawLine) {
    const logEntry = {
      id: Date.now().toString() + Math.random(),
      rawMessage: rawLine,
      metadata: {}
    };

    // Extract basic fields based on group mappings
    Object.entries(groups).forEach(([field, index]) => {
      if (match[index]) {
        logEntry[field] = match[index].trim();
      }
    });

    // Set timestamp (prefer ISO format)
    logEntry.timestamp = logEntry.timestamp_iso || logEntry.timestamp_simple || new Date().toISOString();

    // Extract metadata using schema patterns
    if (this.schema.metadata_extraction) {
      Object.entries(this.schema.metadata_extraction).forEach(([key, config]) => {
        const metaMatch = logEntry.message?.match(new RegExp(config.pattern));
        if (metaMatch) {
          logEntry.metadata[key] = metaMatch[1];
        }
      });
    }

    // Determine step and action type
    this.classifyLogEntry(logEntry);

    return logEntry;
  }

  classifyLogEntry(logEntry) {
    if (!this.schema.step_types || !logEntry.message) return;

    Object.entries(this.schema.step_types).forEach(([stepType, config]) => {
      config.patterns.forEach(pattern => {
        if (logEntry.message.includes(pattern)) {
          logEntry.action = config.action;
          logEntry.stepType = stepType;

          // Extract additional data based on patterns
          if (config.extract_data) {
            Object.entries(config.extract_data).forEach(([key, extractPattern]) => {
              if (typeof extractPattern === 'string') {
                const match = logEntry.message.match(new RegExp(extractPattern));
                if (match) {
                  logEntry.metadata[key] = match[1];
                }
              } else {
                logEntry.metadata[key] = extractPattern;
              }
            });
          }
        }
      });
    });
  }

  processLogEntry(logEntry) {
    if (!logEntry) return;

    // Get or create workflow run
    const runId = logEntry.run_id || 'default-run';
    let run = this.workflowRuns.get(runId);
    
    if (!run) {
      run = {
        id: runId,
        type: this.extractWorkflowType(runId),
        status: 'running',
        startTime: logEntry.timestamp,
        steps: [],
        eventCount: 0,
        metadata: {}
      };
      this.workflowRuns.set(runId, run);
      this.stats.totalRuns++;
    }

    // Update service status
    this.updateServiceStatus(logEntry);

    // Handle different log entry actions
    this.handleLogAction(run, logEntry);

    // Add log to appropriate step
    this.addLogToStep(run, logEntry);

    return run;
  }

  extractWorkflowType(runId) {
    if (!this.schema.workflow_settings?.run_type_extraction) {
      return 'workflow';
    }

    const config = this.schema.workflow_settings.run_type_extraction;
    const mappings = config.mappings || {};

    // Check for pattern matches in run ID
    for (const [pattern, typeName] of Object.entries(mappings)) {
      if (pattern !== 'default' && runId.includes(pattern)) {
        return typeName;
      }
    }

    return mappings.default || 'Workflow Run';
  }

  handleLogAction(run, logEntry) {
    const action = logEntry.action;
    const metadata = logEntry.metadata || {};

    switch (action) {
      case 'workflow_start':
        run.startTime = logEntry.timestamp;
        if (metadata.workflow_type || metadata.pipeline_name) {
          run.type = metadata.workflow_type || metadata.pipeline_name;
        }
        break;

      case 'workflow_end':
        run.endTime = logEntry.timestamp;
        run.status = metadata.success ? 'success' : 'error';
        if (metadata.duration) {
          run.duration = parseFloat(metadata.duration);
        }
        if (run.status === 'success') {
          this.stats.successfulRuns++;
        } else {
          this.stats.failedRuns++;
        }
        this.updateStats();
        break;

      case 'step_start':
        this.handleStepStart(run, logEntry, metadata);
        break;

      case 'step_end':
        this.handleStepEnd(run, logEntry, metadata);
        break;
    }
  }

  handleStepStart(run, logEntry, metadata) {
    const stepName = metadata.step_name;
    if (!stepName) return;

    // Generate a more unique step ID using timestamp + random component
    const uniqueId = `${run.id}-step-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const step = {
      id: uniqueId,
      name: stepName,
      module: logEntry.module || logEntry.component || 'unknown',
      status: 'running',
      startTime: logEntry.timestamp,
      logs: [],
      metadata: { ...metadata }
    };

    // Update existing step or add new one
    const existingStepIndex = run.steps.findIndex(s => 
      s.name === stepName && 
      s.metadata.event_id === metadata.event_id &&
      s.status === 'running'
    );
    
    if (existingStepIndex >= 0) {
      run.steps[existingStepIndex] = { ...run.steps[existingStepIndex], ...step };
    } else {
      run.steps.push(step);
    }
  }

  handleStepEnd(run, logEntry, metadata) {
    const stepName = metadata.step_name;
    if (!stepName) return;

    const step = run.steps.find(s => 
      s.name === stepName && 
      s.metadata.event_id === metadata.event_id &&
      s.status === 'running'
    );
    
    if (step) {
      step.endTime = logEntry.timestamp;
      step.status = metadata.success ? 'success' : 'error';
      
      if (step.startTime && step.endTime) {
        const start = new Date(step.startTime);
        const end = new Date(step.endTime);
        step.duration = (end - start) / 1000;
      }
    }
  }

  addLogToStep(run, logEntry) {
    // Find the most appropriate step for this log entry
    let targetStep = null;

    // If there's an event/batch ID, try to match it
    const eventId = logEntry.metadata?.event_id || logEntry.metadata?.batch_id;
    if (eventId) {
      targetStep = run.steps.find(s => 
        s.metadata.event_id === eventId && 
        s.module === (logEntry.module || logEntry.component)
      );
    }

    // Otherwise, find the latest step for this module
    if (!targetStep) {
      const moduleSteps = run.steps.filter(s => 
        s.module === (logEntry.module || logEntry.component)
      );
      targetStep = moduleSteps[moduleSteps.length - 1];
    }

    // If no step found, create a generic one
    if (!targetStep) {
      // Generate a more unique step ID using timestamp + random component
      const uniqueId = `${run.id}-step-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      
      targetStep = {
        id: uniqueId,
        name: `${logEntry.module || logEntry.component || 'unknown'} operation`,
        module: logEntry.module || logEntry.component || 'unknown',
        status: 'running',
        startTime: logEntry.timestamp,
        logs: [],
        metadata: { ...logEntry.metadata }
      };
      run.steps.push(targetStep);
    }

    targetStep.logs.push(logEntry);

    // Update step status based on log level
    if (logEntry.level === 'ERROR') {
      targetStep.status = 'error';
    } else if (logEntry.level === 'WARNING' && targetStep.status !== 'error') {
      targetStep.status = 'warning';
    }
  }

  updateServiceStatus(logEntry) {
    if (!this.schema.services) return;

    const module = logEntry.module || logEntry.component || '';
    const level = logEntry.level || '';
    const message = logEntry.message || '';

    Object.entries(this.schema.services).forEach(([serviceKey, serviceConfig]) => {
      // Check if this log entry is related to this service
      const isRelated = serviceConfig.module_patterns?.some(pattern => 
        module.toLowerCase().includes(pattern.toLowerCase())
      );

      if (isRelated) {
        const indicators = serviceConfig.health_indicators || {};
        
        if (level === 'ERROR' || (indicators.error && new RegExp(indicators.error).test(message))) {
          this.serviceStatus[serviceKey] = 'error';
        } else if (level === 'WARNING' || (indicators.warning && new RegExp(indicators.warning).test(message))) {
          if (this.serviceStatus[serviceKey] !== 'error') {
            this.serviceStatus[serviceKey] = 'warning';
          }
        } else if (indicators.healthy && new RegExp(indicators.healthy).test(message)) {
          if (this.serviceStatus[serviceKey] !== 'error') {
            this.serviceStatus[serviceKey] = 'healthy';
          }
        }
      }
    });
  }

  updateStats() {
    const runs = Array.from(this.workflowRuns.values());
    const completedRuns = runs.filter(r => r.status !== 'running');
    
    this.stats.errorRate = completedRuns.length > 0 ? 
      (this.stats.failedRuns / completedRuns.length) * 100 : 0;
    
    const avgDuration = completedRuns
      .filter(r => r.duration)
      .reduce((sum, r) => sum + r.duration, 0) / Math.max(1, completedRuns.filter(r => r.duration).length);
    
    this.stats.averageDuration = avgDuration || 0;
    
    if (completedRuns.length > 0) {
      this.stats.lastRunTime = completedRuns
        .sort((a, b) => new Date(b.endTime) - new Date(a.endTime))[0]?.endTime;
    }

    // Count total events/batches processed
    this.stats.totalEvents = runs.reduce((sum, run) => {
      const eventIds = new Set();
      run.steps.forEach(step => {
        const eventId = step.metadata?.event_id || step.metadata?.batch_id;
        if (eventId) eventIds.add(eventId);
      });
      return sum + eventIds.size;
    }, 0);
  }

  buildWorkflowGraph(runId) {
    const run = this.workflowRuns.get(runId);
    if (!run) return null;

    const nodes = [];
    const edges = [];
    const layout = this.schema.workflow_settings?.layout || {};
    const spacing = layout.spacing || { horizontal: 350, vertical: 120 };

    // Create start node
    const startNodeConfig = this.schema.node_types?.start || {};
    nodes.push({
      id: 'start',
      type: 'start',
      position: { x: 50, y: 100 },
      data: {
        label: startNodeConfig.label || 'Start',
        status: 'success',
        module: 'workflow',
        icon: startNodeConfig.icon || '▶️'
      }
    });

    // Group steps by event/batch ID
    const stepsByEvent = new Map();
    run.steps.forEach(step => {
      const eventId = step.metadata?.event_id || step.metadata?.batch_id || 'main';
      if (!stepsByEvent.has(eventId)) {
        stepsByEvent.set(eventId, []);
      }
      stepsByEvent.get(eventId).push(step);
    });

    let xPos = 50 + spacing.horizontal;
    let lastNodeId = 'start';
    let eventIndex = 0;

    // Create nodes for each event group
    for (const [eventId, steps] of stepsByEvent) {
      let yPos = 100;
      
      // Create step nodes
      const uniqueSteps = this.deduplicateSteps(steps);
      uniqueSteps.forEach((step, index) => {
        // Ensure unique node ID by combining step ID with event ID and index
        const nodeId = `step-${step.id}-${eventId}-${index}`;
        const stepNodeConfig = this.schema.node_types?.step || {};
        
        nodes.push({
          id: nodeId,
          type: 'step',
          position: { x: xPos, y: yPos + index * spacing.vertical },
          data: {
            label: step.name,
            step: step,
            status: step.status,
            module: step.module,
            duration: step.duration,
            logs: step.logs,
            metadata: step.metadata,
            icon: stepNodeConfig.icon || '⚙️'
          }
        });

        // Connect steps
        if (index === 0) {
          edges.push({
            id: `${lastNodeId}-${nodeId}`,
            source: lastNodeId,
            target: nodeId,
            animated: step.status === 'running',
            style: this.getEdgeStyle(step.status)
          });
        } else {
          const prevNodeId = `step-${uniqueSteps[index - 1].id}-${eventId}-${index - 1}`;
          edges.push({
            id: `${prevNodeId}-${nodeId}`,
            source: prevNodeId,
            target: nodeId,
            animated: step.status === 'running',
            style: this.getEdgeStyle(step.status)
          });
        }

        if (index === uniqueSteps.length - 1) {
          lastNodeId = nodeId;
        }
      });

      xPos += spacing.horizontal;
      eventIndex++;
    }

    // Create end node
    const endNodeConfig = this.schema.node_types?.end || {};
    nodes.push({
      id: 'end',
      type: 'end',
      position: { x: xPos, y: 100 },
      data: {
        label: endNodeConfig.label || 'End',
        status: run.status === 'running' ? 'pending' : run.status,
        module: 'workflow',
        icon: endNodeConfig.icon || '⏹️'
      }
    });

    edges.push({
      id: `${lastNodeId}-end`,
      source: lastNodeId,
      target: 'end',
      animated: run.status === 'running',
      style: this.getEdgeStyle(run.status)
    });

    return {
      run,
      nodes,
      edges
    };
  }

  deduplicateSteps(steps) {
    const uniqueSteps = [];
    const seen = new Set();

    steps.forEach(step => {
      const key = `${step.name}-${step.metadata?.event_id || step.metadata?.batch_id || 'none'}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueSteps.push(step);
      }
    });

    return uniqueSteps.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  }

  getEdgeStyle(status) {
    const statusConfig = this.schema.status_mapping?.[status];
    if (statusConfig) {
      return { stroke: statusConfig.color, strokeWidth: 2 };
    }

    // Fallback colors
    switch (status) {
      case 'success':
        return { stroke: '#10b981', strokeWidth: 2 };
      case 'error':
        return { stroke: '#ef4444', strokeWidth: 2 };
      case 'warning':
        return { stroke: '#f59e0b', strokeWidth: 2 };
      case 'running':
        return { stroke: '#3b82f6', strokeWidth: 2 };
      default:
        return { stroke: '#6b7280', strokeWidth: 1 };
    }
  }

  getRecentRuns(limit = 10) {
    return Array.from(this.workflowRuns.values())
      .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))
      .slice(0, limit);
  }

  getCurrentRun() {
    return Array.from(this.workflowRuns.values())
      .find(run => run.status === 'running');
  }

  getDashboardData() {
    return {
      currentRun: this.getCurrentRun(),
      recentRuns: this.getRecentRuns(5),
      stats: this.stats,
      serviceStatus: this.serviceStatus,
      recentLogs: this.getRecentLogs(20),
      workflowConfig: {
        name: this.schema.metadata?.name || 'Workflow',
        title: this.schema.dashboard?.title || 'Workflow Dashboard',
        subtitle: this.schema.dashboard?.subtitle || 'Real-time Monitoring'
      }
    };
  }

  getRecentLogs(limit = 50) {
    const allLogs = [];
    this.workflowRuns.forEach(run => {
      run.steps.forEach(step => {
        allLogs.push(...step.logs);
      });
    });

    return allLogs
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, limit);
  }

  getWorkflowSchema() {
    return this.schema;
  }
}

module.exports = GenericLogParser; 