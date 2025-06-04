# Grafana Streaming Dashboard

This implementation replaces the separate Express server with Next.js API routes that stream logs directly from Grafana/Loki, process them server-side, and deliver real-time updates to the frontend via Server-Sent Events.

## Architecture

```
Grafana/Loki → Next.js API Routes → Frontend (SSE)
                     ↓
                  LogParser
                  ↓
              Workflow Processing
```

## Features

✅ **No Separate Server Required** - Everything runs in Next.js  
✅ **Real-time Grafana Streaming** - Direct connection to Grafana API  
✅ **Server-side Log Processing** - Complex parsing and workflow tracking  
✅ **Efficient Updates** - Batched Server-Sent Events  
✅ **Historical Queries** - Load historical logs on demand  
✅ **Type Safety** - Full TypeScript support  

## Setup

### 1. Environment Configuration

Create a `.env.local` file:

```bash
# Grafana Configuration
GRAFANA_URL=http://localhost:3001
GRAFANA_API_KEY=your_grafana_api_key_here
GRAFANA_DATASOURCE_UID=your_loki_datasource_uid

# Optional: Basic Auth (use instead of API key)
# GRAFANA_USERNAME=admin
# GRAFANA_PASSWORD=admin
```

### 2. Install Dependencies

```bash
pnpm install
```

The required dependencies are already in `package.json`:
- `js-yaml` - For schema parsing
- `@types/js-yaml` - TypeScript types

### 3. Start the Application

```bash
pnpm dev
```

## Usage

### Access the Dashboard

Visit: [http://localhost:3000/grafana](http://localhost:3000/grafana)

### API Endpoints

#### Real-time Streaming
```
GET /api/grafana/stream?query={job="app"}&batchSize=10
```
- Returns Server-Sent Events stream
- Processes logs with your existing schema
- Batches updates for performance

#### Historical Query
```
POST /api/grafana/query
Content-Type: application/json

{
  "query": "{job=\"app\"} |= \"RUN:\"",
  "startTime": "2025-01-01T00:00:00Z",
  "endTime": "2025-01-02T00:00:00Z",
  "processLogs": true
}
```

#### Dashboard Data
```
GET /api/grafana/dashboard
```

#### Recent Runs
```
GET /api/grafana/runs?limit=10
```

#### Individual Run
```
GET /api/grafana/runs/[runId]
```

## Components

### GrafanaStreamDashboard

Main React component that:
- Connects to streaming API via EventSource
- Displays real-time dashboard stats
- Shows recent logs with syntax highlighting
- Lists workflow runs with status indicators
- Allows custom LogQL queries
- Supports historical data loading

**Props:**
- `grafanaQuery` - LogQL query string
- `batchSize` - Number of logs per batch
- `autoStart` - Auto-connect on mount

### LogParser

TypeScript class that:
- Loads YAML workflow schemas
- Parses log lines using regex patterns
- Tracks workflow runs and steps
- Calculates dashboard statistics
- Extracts metadata from logs

### GrafanaClient

HTTP client for Grafana API:
- Streams logs via fetch with ReadableStream
- Queries historical data
- Handles authentication (API key or basic auth)
- Supports both REST API and WebSocket

## Configuration

### Grafana Setup

1. **Create API Key:**
   - Grafana → Configuration → API Keys
   - Role: Viewer (minimum required)

2. **Get Datasource UID:**
   - Grafana → Configuration → Data Sources
   - Click on your Loki datasource
   - Copy the UID from the URL

3. **Test Connection:**
   ```bash
   curl -H "Authorization: Bearer YOUR_API_KEY" \
        http://localhost:3001/api/ds/query \
        -d '{"queries":[{"datasource":{"uid":"YOUR_UID","type":"loki"},"expr":"{job=\"app\"}","queryType":"range","refId":"A"}]}'
   ```

### LogQL Queries

Examples of useful queries:

```logql
# All workflow logs
{job="app"} |= "RUN:"

# Error logs only
{job="app"} |= "ERROR"

# Specific workflow
{job="app"} |= "recent_events"

# Time range
{job="app"} |= "RUN:" | ts > 1h

# Multiple filters
{job="app"} |= "RUN:" |= "STEP:"
```

## Schema Configuration

Your existing workflow schemas in `schemas/` directory are fully supported:

```yaml
# schemas/calendly-workflow.yaml
metadata:
  name: "Calendly Event Processing"

log_parsing:
  patterns:
    structured:
      regex: '^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) .* - \[RUN:([^\]]+)\] .*'
      groups:
        timestamp_simple: 1
        run_id: 2
        # ... more groups
```

## Performance

- **Batched Updates**: Logs are batched every 1 second
- **Memory Management**: Keeps only last 100 logs in frontend
- **Efficient Parsing**: Server-side processing prevents frontend overload
- **Connection Pooling**: Reuses HTTP connections to Grafana

## Troubleshooting

### Connection Issues

1. **Check Grafana URL**: Ensure `GRAFANA_URL` is accessible
2. **Verify API Key**: Test with curl command above
3. **CORS Issues**: Grafana should allow requests from your domain
4. **Network**: Check firewall/proxy settings

### No Logs Appearing

1. **Check LogQL Query**: Test query in Grafana Explore
2. **Verify Data Source**: Ensure Loki has logs
3. **Schema Matching**: Check if log format matches schema patterns
4. **Time Range**: Recent logs may not be immediately available

### Performance Issues

1. **Reduce Batch Size**: Lower `batchSize` prop
2. **Limit Query Scope**: Use more specific LogQL queries
3. **Increase Flush Interval**: Modify `1000ms` interval in stream route

## Migration from Express Server

To migrate from the existing Express server:

1. **Update Frontend**: Use `/grafana` page instead of old dashboard
2. **Environment**: Move Grafana config to `.env.local`
3. **Remove Server**: Delete or comment out `"server"` script in `package.json`
4. **Test**: Verify all functionality works via API routes

## Benefits Over Express Server

✅ **Simplified Deployment**: One application instead of two  
✅ **Better Type Safety**: Shared types between API and frontend  
✅ **Easier Development**: Single dev server  
✅ **Modern Architecture**: Server-Sent Events vs WebSockets  
✅ **Better Error Handling**: Next.js error boundaries  
✅ **Automatic Scaling**: Next.js handles concurrency  

---

**Next Steps:**
1. Set up your Grafana connection in `.env.local`
2. Test the streaming dashboard at `/grafana`
3. Customize LogQL queries for your use case
4. Remove the old Express server when satisfied 