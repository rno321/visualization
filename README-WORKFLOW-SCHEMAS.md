# Generic Workflow Visualization Platform

## 🎯 Overview

This visualization platform has been refactored into a **generic, schema-driven system** that can visualize **any workflow type** by simply providing a YAML configuration file. No more hardcoded workflows!

## 🏗️ Architecture

```
visualization/
├── config/
│   └── workflow.config.json          # Main configuration
├── schemas/
│   ├── calendly-workflow.yaml         # Example: Calendly workflow schema
│   └── data-pipeline.yaml            # Example: Data pipeline schema
├── server/
│   ├── GenericLogParser.js           # Schema-driven log parser
│   └── index.js                      # Generic server
└── src/
    ├── components/
    │   ├── WorkflowSelector.tsx       # Switch between workflows
    │   └── ...
    └── app/
        └── page.tsx                   # Dynamic dashboard
```

## 🚀 Quick Start

### 1. **Switch Workflows**
Use the WorkflowSelector component in the dashboard to switch between different workflow types:
- Click the "WF" widget in the top section
- Select from available workflows
- System automatically reloads with new schema

### 2. **Add Your Own Workflow**

1. **Create a schema file**: `schemas/my-workflow.yaml`
2. **Add to config**: Update `config/workflow.config.json`
3. **Restart server**: The system will auto-detect your new workflow

## 📋 Schema Format

### Basic Structure

```yaml
metadata:
  name: "My Workflow"
  description: "Description of what this workflow does"
  version: "1.0.0"
  author: "Your Name"

log_parsing:
  patterns:
    structured:
      regex: '...'  # Primary log parsing pattern
      groups:       # Capture group mappings
        timestamp_iso: 1
        level: 2
        module: 3
        message: 4

step_types:
  workflow_start:
    patterns: ["Starting workflow"]
    action: "workflow_start"
    
services:
  my_service:
    name: "My Service"
    icon: "🔧"
    health_indicators:
      healthy: "Success|Connected"
      error: "Error|Failed"

dashboard:
  title: "My Workflow Dashboard"
  stats:
    - name: "Total Runs"
      field: "totalRuns"
      icon: "📊"
      color: "blue"
```

## 🔧 Schema Components

### 1. **Log Parsing**
Define how to extract data from your log files:

```yaml
log_parsing:
  patterns:
    structured:
      regex: '^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z) \[(\w+)\] \[(\w+)\] (.+)$'
      groups:
        timestamp_iso: 1    # ISO timestamp
        level: 2           # LOG, ERROR, WARNING
        module: 3          # Component name
        message: 4         # Log message
    
    simple:              # Fallback pattern
      regex: '(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z) (.+)'
      groups:
        timestamp_iso: 1
        message: 2
```

### 2. **Step Types**
Define workflow steps and how to detect them:

```yaml
step_types:
  data_extraction:
    patterns:
      - "Starting data extraction"
      - "BEGIN EXTRACT"
    action: "step_start"
    extract_data:
      step_name: "extraction"
  
  data_load_complete:
    patterns:
      - "Data load completed"
    action: "step_end"
    extract_data:
      step_name: "loading"
      success: true
```

### 3. **Services & Health Monitoring**
Define services to monitor:

```yaml
services:
  database:
    name: "Database"
    icon: "🗄️"
    module_patterns:
      - "db"
      - "database"
    health_indicators:
      healthy: "Connected|Available"
      warning: "Slow|Degraded"
      error: "Connection failed|Timeout"
```

### 4. **Dashboard Configuration**
Customize the dashboard appearance:

```yaml
dashboard:
  title: "ETL Pipeline Dashboard"
  subtitle: "Data Processing Monitor"
  
  stats:
    - name: "Records Processed"
      field: "totalRecords"
      icon: "📊"
      color: "green"
      format: "{value} records"
    
    - name: "Average Duration"
      field: "averageDuration"
      icon: "⏱️"
      color: "purple"
      format: "{value}min"
```

### 5. **Layout & Visualization**
Configure how workflows are displayed:

```yaml
workflow_settings:
  layout:
    direction: "horizontal"    # horizontal | vertical
    spacing:
      horizontal: 300
      vertical: 120
    auto_layout: true
  
  real_time:
    update_interval: 500       # Update frequency (ms)
    max_logs_display: 100      # Max logs to show
```

### 6. **Log Sources**
Specify which log files to monitor:

```yaml
log_sources:
  - path: "../my-workflow.log"
    type: "file"
    encoding: "utf8"
  
  - path: "../debug.log"
    type: "file"
    encoding: "utf8"
    optional: true               # Won't error if missing
```

## 📝 Example Workflows

### Data Pipeline
```yaml
metadata:
  name: "Data Pipeline Processing"
  description: "ETL pipeline for data extraction, transformation, and loading"

step_types:
  extract_start:
    patterns: ["Starting data extraction"]
    action: "step_start"
    extract_data:
      step_name: "extraction"
  
  transform_start:
    patterns: ["Starting data transformation"]
    action: "step_start" 
    extract_data:
      step_name: "transformation"
```

### API Processing
```yaml
metadata:
  name: "API Request Processing"
  description: "REST API request processing pipeline"

step_types:
  api_request:
    patterns: ["Incoming request"]
    action: "step_start"
    extract_data:
      step_name: "request_processing"
  
  api_response:
    patterns: ["Response sent"]
    action: "step_end"
```

## 🔄 Adding a New Workflow

### Step 1: Create Schema File
Create `schemas/my-new-workflow.yaml`:

```yaml
metadata:
  name: "My New Workflow"
  description: "Description of my workflow"
  version: "1.0.0"

log_parsing:
  patterns:
    structured:
      regex: '^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) \[([^\]]+)\] (.+)$'
      groups:
        timestamp_simple: 1
        module: 2
        message: 3

step_types:
  start:
    patterns: ["Workflow started"]
    action: "workflow_start"
  
  end:
    patterns: ["Workflow completed"]
    action: "workflow_end"

services:
  my_service:
    name: "My Service"
    icon: "🔧"

dashboard:
  title: "My Workflow Dashboard"
  subtitle: "Real-time Monitoring"

log_sources:
  - path: "../my-workflow.log"
    type: "file"
    encoding: "utf8"
```

### Step 2: Update Configuration
Edit `config/workflow.config.json`:

```json
{
  "current_workflow": "calendly-workflow",
  "available_workflows": {
    "calendly-workflow": {
      "name": "Calendly Event Processing",
      "schema_path": "./schemas/calendly-workflow.yaml",
      "description": "Visualizes Calendly event processing workflows"
    },
    "my-new-workflow": {
      "name": "My New Workflow",
      "schema_path": "./schemas/my-new-workflow.yaml", 
      "description": "My custom workflow description"
    }
  }
}
```

### Step 3: Restart Server
```bash
node server/index.js
```

### Step 4: Switch Workflows
- Open the dashboard
- Click the WorkflowSelector widget
- Select "My New Workflow"
- System automatically reloads with your new schema

## 🎨 Customization Options

### Colors & Icons
```yaml
status_mapping:
  success:
    color: "#10B981"
    icon: "✅"
    style: "border-green-500 bg-green-50"
  
  error:
    color: "#EF4444" 
    icon: "💥"
    style: "border-red-500 bg-red-50"

node_types:
  start:
    label: "Pipeline Start"
    icon: "🚀"
    color: "#10B981"
    shape: "circle"
```

### Statistics Display
```yaml
dashboard:
  stats:
    - name: "Success Rate"
      field: "successRate"
      icon: "📈"
      color: "green"
      format: "{value}%"
    
    - name: "Throughput"
      field: "throughput"
      icon: "⚡"
      color: "blue"
      format: "{value}/min"
```

## 🔍 Metadata Extraction

Extract custom data from log messages:

```yaml
metadata_extraction:
  user_id:
    pattern: '"user_id":\s*"([^"]+)"'
  
  request_id:
    pattern: 'request_id=([a-f0-9-]+)'
  
  duration:
    pattern: 'took (\d+)ms'
```

## 🚦 Health Indicators

Define how to determine service health:

```yaml
services:
  api_gateway:
    name: "API Gateway"
    icon: "🌐"
    module_patterns: ["gateway", "api"]
    health_indicators:
      healthy: "200|SUCCESS|Connected"
      warning: "429|SLOW|Throttled"
      error: "500|ERROR|Timeout|Failed"
```

## 📊 Real-time Features

Configure real-time behavior:

```yaml
workflow_settings:
  real_time:
    log_batch_size: 50         # Process logs in batches
    update_interval: 500       # Update UI every 500ms
    max_logs_display: 100      # Show max 100 logs
    
  run_type_extraction:
    pattern: "run_id"
    mappings:
      "batch": "Batch Processing"
      "realtime": "Real-time Processing"
      "default": "Processing"
```

## 🎯 Best Practices

### 1. **Log Format Consistency**
- Use structured logging with consistent timestamp formats
- Include module/component names in logs
- Use clear status indicators (SUCCESS, ERROR, etc.)

### 2. **Schema Organization**
- Keep schemas simple and focused
- Use descriptive names for services and steps
- Include version numbers for schema evolution

### 3. **Performance**
- Set appropriate `update_interval` for your use case
- Limit `max_logs_display` for better performance
- Use `optional: true` for non-critical log sources

### 4. **Monitoring**
- Define clear health indicators
- Use meaningful icons and colors
- Group related services logically

## 🧪 Testing Your Schema

1. **Validate YAML**: Ensure your schema file is valid YAML
2. **Check Patterns**: Test regex patterns with sample log lines
3. **Monitor Health**: Verify service status detection works
4. **Test Switching**: Ensure workflow switching works smoothly

## 🔧 Troubleshooting

### Schema Not Loading
- Check YAML syntax
- Verify file paths in `workflow.config.json`
- Check server logs for parsing errors

### Logs Not Parsing
- Verify regex patterns match your log format
- Check log file paths in schema
- Ensure log files are readable

### Services Not Detecting
- Check `module_patterns` match your log modules
- Verify `health_indicators` patterns
- Test with sample log entries

## 🚀 Advanced Features

### Custom Node Types
```yaml
node_types:
  api_call:
    icon: "🌐"
    color: "#3B82F6"
    shape: "diamond"
    min_width: 200
```

### Complex Workflows
```yaml
step_types:
  parallel_start:
    patterns: ["Starting parallel processing"]
    action: "parallel_start"
  
  parallel_end:
    patterns: ["Parallel processing complete"]
    action: "parallel_end"
```

This generic system now supports **any workflow type** - from data pipelines to API processing to ML training pipelines. Just create a schema and start visualizing! 