'use client';

import React, { useState, useEffect } from 'react';
import { useTheme } from './ThemeContext';

interface WorkflowInfo {
  current: string;
  available: Record<string, {
    name: string;
    schema_path: string;
    description: string;
  }>;
  schema: any;
}

interface WorkflowSelectorProps {
  onWorkflowChange?: (workflowId: string) => void;
}

export default function WorkflowSelector({ onWorkflowChange }: WorkflowSelectorProps) {
  const [workflowInfo, setWorkflowInfo] = useState<WorkflowInfo | null>(null);
  const [isChanging, setIsChanging] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const { theme: currentTheme } = useTheme();

  useEffect(() => {
    fetchWorkflowInfo();
  }, []);

  const fetchWorkflowInfo = async () => {
    try {
      const response = await fetch('http://localhost:8080/api/workflows');
      if (response.ok) {
        const data = await response.json();
        setWorkflowInfo(data);
        return;
      }
    } catch (error) {
      console.log('Local workflow server not available, using Grafana defaults');
    }
    
    // Set default workflow info for Grafana mode when local server is not available
    setWorkflowInfo({
      current: 'grafana-workflow',
      available: {
        'grafana-workflow': {
          name: 'Grafana Workflow',
          schema_path: 'grafana-schema.yaml',
          description: 'Real-time workflow monitoring via Grafana and Loki'
        }
      },
      schema: {
        metadata: {
          version: '1.0.0',
          author: 'Grafana Integration',
          description: 'Workflow dashboard powered by Grafana streaming data'
        },
        services: {
          grafana: { name: 'Grafana', icon: '📊' },
          loki: { name: 'Loki', icon: '📝' },
          app: { name: 'Application', icon: '⚙️' }
        },
        log_sources: ['grafana-loki'],
        step_types: {},
        workflow_settings: {
          layout: { direction: 'horizontal' }
        }
      }
    });
  };

  const handleWorkflowChange = async (workflowId: string) => {
    if (workflowId === workflowInfo?.current || isChanging) return;

    setIsChanging(true);
    try {
      const response = await fetch('http://localhost:8080/api/workflow/switch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ workflowId }),
      });

      if (response.ok) {
        const result = await response.json();
        console.log('✅ Workflow switched:', result.message);
        
        // Update local state
        setWorkflowInfo(prev => prev ? { ...prev, current: workflowId } : null);
        
        // Notify parent component
        onWorkflowChange?.(workflowId);
        
        // Refresh the page to reload with new schema
        window.location.reload();
      } else {
        console.error('Failed to switch workflow');
      }
    } catch (error) {
      console.log('Local workflow server not available - workflow switching disabled in Grafana mode');
      // In Grafana mode, just update the local state without server communication
      setWorkflowInfo(prev => prev ? { ...prev, current: workflowId } : null);
      onWorkflowChange?.(workflowId);
    } finally {
      setIsChanging(false);
    }
  };

  if (!workflowInfo) {
    return (
      <div className={`animate-pulse ${currentTheme.dashboard.cards.background} rounded-lg p-3`}>
        <div className="h-4 bg-gray-300 rounded w-24"></div>
      </div>
    );
  }

  const currentWorkflow = workflowInfo.available[workflowInfo.current];
  const schemaMetadata = workflowInfo.schema?.metadata;

  return (
    <div className={`${currentTheme.dashboard.cards.background} rounded-lg border ${currentTheme.dashboard.cards.border} shadow-sm`}>
      {/* Header */}
      <div 
        className="flex items-center justify-between p-4 cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">WF</span>
          </div>
          <div>
            <h3 className={`font-medium ${currentTheme.dashboard.cards.text}`}>
              {currentWorkflow?.name || 'Unknown Workflow'}
            </h3>
            <p className={`text-xs ${currentTheme.dashboard.cards.text} opacity-70`}>
              {schemaMetadata?.version && `v${schemaMetadata.version}`}
              {schemaMetadata?.author && ` • ${schemaMetadata.author}`}
            </p>
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          {isChanging && (
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500"></div>
          )}
          <button className={`transform transition-transform ${isExpanded ? 'rotate-180' : ''}`}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="border-t border-gray-200 dark:border-gray-700">
          {/* Current Workflow Info */}
          <div className="p-4 bg-gray-50 dark:bg-gray-800/50">
            <h4 className={`font-medium text-sm ${currentTheme.dashboard.cards.text} mb-2`}>
              Current Workflow
            </h4>
            <div className={`text-sm ${currentTheme.dashboard.cards.text} opacity-80 space-y-1`}>
              {schemaMetadata?.description && (
                <p>{schemaMetadata.description}</p>
              )}
              <div className="flex flex-wrap gap-2 mt-2">
                <span className="px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 rounded text-xs">
                  {workflowInfo.current}
                </span>
                {workflowInfo.schema?.log_sources?.length && (
                  <span className="px-2 py-1 bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 rounded text-xs">
                    {workflowInfo.schema.log_sources.length} log source{workflowInfo.schema.log_sources.length !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Available Workflows */}
          <div className="p-4">
            <h4 className={`font-medium text-sm ${currentTheme.dashboard.cards.text} mb-3`}>
              Available Workflows
            </h4>
            <div className="space-y-2">
              {Object.entries(workflowInfo.available).map(([workflowId, workflow]) => (
                <div
                  key={workflowId}
                  className={`p-3 rounded-lg border-2 transition-all cursor-pointer ${
                    workflowId === workflowInfo.current
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                  }`}
                  onClick={() => handleWorkflowChange(workflowId)}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h5 className={`font-medium text-sm ${currentTheme.dashboard.cards.text}`}>
                        {workflow.name}
                      </h5>
                      <p className={`text-xs ${currentTheme.dashboard.cards.text} opacity-70 mt-1`}>
                        {workflow.description}
                      </p>
                    </div>
                    {workflowId === workflowInfo.current && (
                      <div className="flex items-center">
                        <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                        <span className="ml-2 text-xs text-green-600 dark:text-green-400 font-medium">
                          Active
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Schema Details */}
          {workflowInfo.schema && (
            <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
              <h4 className={`font-medium text-sm ${currentTheme.dashboard.cards.text} mb-2`}>
                Schema Configuration
              </h4>
              <div className="text-xs space-y-1">
                {workflowInfo.schema.services && (
                  <div className={`${currentTheme.dashboard.cards.text} opacity-80`}>
                    <span className="font-medium">Services:</span>{' '}
                    {Object.keys(workflowInfo.schema.services).join(', ')}
                  </div>
                )}
                {workflowInfo.schema.step_types && (
                  <div className={`${currentTheme.dashboard.cards.text} opacity-80`}>
                    <span className="font-medium">Step Types:</span>{' '}
                    {Object.keys(workflowInfo.schema.step_types).length} defined
                  </div>
                )}
                {workflowInfo.schema.workflow_settings?.layout && (
                  <div className={`${currentTheme.dashboard.cards.text} opacity-80`}>
                    <span className="font-medium">Layout:</span>{' '}
                    {workflowInfo.schema.workflow_settings.layout.direction} layout
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
} 