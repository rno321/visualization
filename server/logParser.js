const fs = require('fs');
const path = require('path');

class LogParser {
  constructor() {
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
    this.serviceStatus = {
      calendly: 'healthy',
      ai: 'healthy',
      email: 'healthy'
    };
  }

  parseLogLine(line) {
    // Parse the structured log format: timestamp - [RUN:run_id] [STEP:step] - module - level - message
    const logPattern = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+) - \[RUN:([^\]]+)\] \[STEP:(\d+)\] - ([^-]+) - (\w+) - (.+)$/;
    const match = line.match(logPattern);
    
    if (!match) {
      // Try to match lines without run/step context
      const simplePattern = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) (.+) - ([^-]+) - (\w+) - (.+)$/;
      const simpleMatch = line.match(simplePattern);
      
      if (simpleMatch) {
        return {
          id: Date.now().toString() + Math.random(),
          timestamp: simpleMatch[1],
          runId: 'no-run',
          step: 0,
          module: simpleMatch[3].trim(),
          level: simpleMatch[4],
          message: simpleMatch[5],
          rawMessage: line,
          metadata: this.extractMetadata(simpleMatch[5])
        };
      }
      return null;
    }

    const [, timestamp1, timestamp2, runId, step, module, level, message] = match;

    return {
      id: `${runId}-${step}-${Date.now()}`,
      timestamp: timestamp2,
      runId,
      step: parseInt(step),
      module: module.trim(),
      level,
      message,
      rawMessage: line,
      eventId: this.extractEventId(message),
      metadata: this.extractMetadata(message)
    };
  }

  extractEventId(message) {
    const eventPattern = /"event_id":\s*"([^"]+)"/;
    const match = message.match(eventPattern);
    return match ? match[1] : null;
  }

  extractMetadata(message) {
    const metadata = {};
    
    // Extract JSON metadata
    const jsonPattern = /\{[^}]+\}/g;
    const jsonMatches = message.match(jsonPattern);
    if (jsonMatches) {
      try {
        const parsed = JSON.parse(jsonMatches[0]);
        Object.assign(metadata, parsed);
      } catch (e) {
        // Ignore parse errors
      }
    }

    // Extract step names
    if (message.includes('📍 Starting step:')) {
      metadata.stepName = message.split('📍 Starting step:')[1].trim();
      metadata.action = 'step_start';
    }
    
    if (message.includes('✅ Completed step:')) {
      metadata.stepName = message.split('✅ Completed step:')[1].trim();
      metadata.action = 'step_end';
      metadata.success = true;
    }

    // Extract workflow completion
    if (message.includes('🏁 Workflow run completed:')) {
      metadata.action = 'workflow_end';
      metadata.success = message.includes('✅ SUCCESS');
      
      const durationMatch = message.match(/Duration:\s*([\d.]+)s/);
      if (durationMatch) {
        metadata.duration = parseFloat(durationMatch[1]);
      }
    }

    // Extract workflow start
    if (message.includes('🚀 Starting workflow run:')) {
      metadata.action = 'workflow_start';
      metadata.workflowType = message.split('🚀 Starting workflow run:')[1].trim();
    }

    // Extract API requests/responses
    if (message.includes('🔵 RAW REQUEST')) {
      metadata.action = 'api_request';
      const serviceMatch = message.match(/\[([^\]]+)\]/);
      if (serviceMatch) {
        metadata.service = serviceMatch[1];
      }
    }

    if (message.includes('🔴 RAW RESPONSE')) {
      metadata.action = 'api_response';
      const serviceMatch = message.match(/\[([^\]]+)\]/);
      if (serviceMatch) {
        metadata.service = serviceMatch[1];
      }
    }

    // Extract AI interactions
    if (message.includes('🤖 AI INTERACTION')) {
      metadata.action = 'ai_interaction';
    }

    // Extract email data
    if (message.includes('📧 EMAIL DATA')) {
      metadata.action = 'email_data';
    }

    return metadata;
  }

  processLogEntry(logEntry) {
    if (!logEntry) return;

    // Get or create workflow run
    let run = this.workflowRuns.get(logEntry.runId);
    if (!run) {
      run = {
        id: logEntry.runId,
        type: this.extractWorkflowType(logEntry.runId),
        status: 'running',
        startTime: logEntry.timestamp,
        steps: [],
        eventCount: 0
      };
      this.workflowRuns.set(logEntry.runId, run);
      this.stats.totalRuns++;
    }

    // Update service status based on logs
    this.updateServiceStatus(logEntry);

    // Handle different types of log entries
    const metadata = logEntry.metadata || {};
    
    switch (metadata.action) {
      case 'workflow_start':
        run.startTime = logEntry.timestamp;
        break;
        
      case 'workflow_end':
        run.endTime = logEntry.timestamp;
        run.status = metadata.success ? 'success' : 'error';
        if (metadata.duration) {
          run.duration = metadata.duration;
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

    // Add log to appropriate step or create a general step
    this.addLogToStep(run, logEntry);

    return run;
  }

  extractWorkflowType(runId) {
    if (runId.startsWith('recent_events')) return 'recent_events';
    if (runId.startsWith('single_event')) return 'single_event';
    if (runId.startsWith('service_test')) return 'service_test';
    return 'workflow';
  }

  handleStepStart(run, logEntry, metadata) {
    const stepName = metadata.stepName;
    if (!stepName) return;

    const step = {
      id: `${run.id}-step-${logEntry.step}`,
      name: stepName,
      module: logEntry.module,
      status: 'running',
      startTime: logEntry.timestamp,
      logs: [],
      eventId: logEntry.eventId,
      metadata: {}
    };

    // Update existing step or add new one
    const existingStepIndex = run.steps.findIndex(s => s.name === stepName && s.eventId === logEntry.eventId);
    if (existingStepIndex >= 0) {
      run.steps[existingStepIndex] = { ...run.steps[existingStepIndex], ...step };
    } else {
      run.steps.push(step);
    }
  }

  handleStepEnd(run, logEntry, metadata) {
    const stepName = metadata.stepName;
    if (!stepName) return;

    const step = run.steps.find(s => s.name === stepName && s.eventId === logEntry.eventId);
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

    // If there's an event ID, try to match it
    if (logEntry.eventId) {
      targetStep = run.steps.find(s => s.eventId === logEntry.eventId && s.module === logEntry.module);
    }

    // Otherwise, find the latest step for this module
    if (!targetStep) {
      const moduleSteps = run.steps.filter(s => s.module === logEntry.module);
      targetStep = moduleSteps[moduleSteps.length - 1];
    }

    // If no step found, create a generic one
    if (!targetStep) {
      targetStep = {
        id: `${run.id}-step-${logEntry.step}`,
        name: `${logEntry.module} operation`,
        module: logEntry.module,
        status: 'running',
        startTime: logEntry.timestamp,
        logs: [],
        eventId: logEntry.eventId,
        metadata: {}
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
    const module = logEntry.module;
    const level = logEntry.level;

    if (module.includes('calendly')) {
      if (level === 'ERROR') {
        this.serviceStatus.calendly = 'error';
      } else if (level === 'WARNING' && this.serviceStatus.calendly !== 'error') {
        this.serviceStatus.calendly = 'warning';
      }
    }

    if (module.includes('ai_service')) {
      if (level === 'ERROR') {
        this.serviceStatus.ai = 'error';
      } else if (level === 'WARNING' && this.serviceStatus.ai !== 'error') {
        this.serviceStatus.ai = 'warning';
      }
    }

    if (module.includes('email_service')) {
      if (level === 'ERROR') {
        this.serviceStatus.email = 'error';
      } else if (level === 'WARNING' && this.serviceStatus.email !== 'error') {
        this.serviceStatus.email = 'warning';
      }
    }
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

    // Count total events processed
    this.stats.totalEvents = runs.reduce((sum, run) => {
      const eventIds = new Set();
      run.steps.forEach(step => {
        if (step.eventId) eventIds.add(step.eventId);
      });
      return sum + eventIds.size;
    }, 0);
  }

  buildWorkflowGraph(runId) {
    const run = this.workflowRuns.get(runId);
    if (!run) return null;

    const nodes = [];
    const edges = [];

    // Create start node
    nodes.push({
      id: 'start',
      type: 'start',
      position: { x: 50, y: 100 },
      data: {
        label: 'Start',
        status: 'success',
        module: 'workflow'
      }
    });

    // Group steps by event ID
    const stepsByEvent = new Map();
    run.steps.forEach(step => {
      const eventId = step.eventId || 'main';
      if (!stepsByEvent.has(eventId)) {
        stepsByEvent.set(eventId, []);
      }
      stepsByEvent.get(eventId).push(step);
    });

    let xPos = 250;
    let lastNodeId = 'start';
    let eventIndex = 0;

    // Create nodes for each event group
    for (const [eventId, steps] of stepsByEvent) {
      let yPos = 100;
      
      if (eventId !== 'main') {
        // Create event node
        const eventNodeId = `event-${eventIndex}`;
        nodes.push({
          id: eventNodeId,
          type: 'event',
          position: { x: xPos, y: yPos },
          data: {
            label: `Event ${eventIndex + 1}`,
            status: 'success',
            module: 'event',
            eventId: eventId
          }
        });

        // Connect to previous node
        edges.push({
          id: `${lastNodeId}-${eventNodeId}`,
          source: lastNodeId,
          target: eventNodeId,
          animated: true
        });

        lastNodeId = eventNodeId;
        yPos += 150;
      }

      // Create step nodes
      const uniqueSteps = this.deduplicateSteps(steps);
      uniqueSteps.forEach((step, index) => {
        const nodeId = `step-${step.id}`;
        
        nodes.push({
          id: nodeId,
          type: 'step',
          position: { x: xPos, y: yPos + index * 120 },
          data: {
            label: step.name,
            step: step,
            status: step.status,
            module: step.module,
            duration: step.duration,
            logs: step.logs,
            eventId: step.eventId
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
          const prevNodeId = `step-${uniqueSteps[index - 1].id}`;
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

      xPos += 300;
      eventIndex++;
    }

    // Create end node
    const endNodeId = 'end';
    nodes.push({
      id: endNodeId,
      type: 'end',
      position: { x: xPos, y: 100 },
      data: {
        label: 'End',
        status: run.status === 'running' ? 'pending' : run.status,
        module: 'workflow'
      }
    });

    edges.push({
      id: `${lastNodeId}-${endNodeId}`,
      source: lastNodeId,
      target: endNodeId,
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
      const key = `${step.name}-${step.eventId || 'none'}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueSteps.push(step);
      }
    });

    return uniqueSteps.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  }

  getEdgeStyle(status) {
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
      recentLogs: this.getRecentLogs(20)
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
}

module.exports = LogParser; 