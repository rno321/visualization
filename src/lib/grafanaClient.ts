export interface GrafanaConfig {
  baseUrl: string;
  apiKey?: string;
  datasourceUid: string;
  username?: string;
  password?: string;
}

export interface LogStream {
  stream: Record<string, string>;
  values: [string, string][]; // [timestamp, message]
}

export interface GrafanaQueryResponse {
  status: string;
  data: {
    resultType: string;
    result: LogStream[];
  };
}

export class GrafanaClient {
  private config: GrafanaConfig;
  private controller?: AbortController;

  constructor(config: GrafanaConfig) {
    this.config = config;
  }

  /**
   * Stream logs in real-time from Grafana
   */
  async *streamLogs(query: string): AsyncGenerator<string> {
    this.controller = new AbortController();
    
    try {
      const url = new URL(`${this.config.baseUrl}/api/ds/query`);
      
      const queryBody = {
        queries: [{
          datasource: {
            uid: this.config.datasourceUid,
            type: 'loki'
          },
          expr: query,
          queryType: 'range',
          refId: 'A',
          maxLines: 1000,
          // Use streaming for real-time logs
          live: true
        }]
      };

      const response = await fetch(url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...this.getAuthHeaders()
        },
        body: JSON.stringify(queryBody),
        signal: this.controller.signal
      });

      if (!response.ok) {
        throw new Error(`Grafana API error: ${response.status} ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.trim()) {
            try {
              const data = JSON.parse(line);
              if (data.results) {
                for (const result of data.results) {
                  if (result.frames) {
                    for (const frame of result.frames) {
                      if (frame.data && frame.data.values) {
                        // Extract log lines from Grafana response
                        const logs = this.extractLogsFromFrame(frame);
                        for (const log of logs) {
                          yield log;
                        }
                      }
                    }
                  }
                }
              }
            } catch (e) {
              // Skip invalid JSON lines
              console.warn('Failed to parse Grafana stream line:', line);
            }
          }
        }
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('Grafana streaming error:', error);
        throw error;
      }
    }
  }

  /**
   * Query historical logs from Grafana
   */
  async queryLogs(query: string, startTime?: Date, endTime?: Date): Promise<string[]> {
    // Try the datasource proxy approach first (works better with Grafana Cloud)
    const proxyUrl = new URL(`${this.config.baseUrl}/api/datasources/proxy/uid/${this.config.datasourceUid}/loki/api/v1/query_range`);
    
    // For historical queries, use proper time range format
    const now = new Date();
    const from = startTime || new Date(now.getTime() - 24 * 60 * 60 * 1000); // Default to 24h ago
    const to = endTime || now;
    
    // Add query parameters for Loki API
    proxyUrl.searchParams.set('query', query);
    proxyUrl.searchParams.set('start', Math.floor(from.getTime() / 1000).toString()); // Unix timestamp in seconds
    proxyUrl.searchParams.set('end', Math.floor(to.getTime() / 1000).toString());
    proxyUrl.searchParams.set('limit', '1000');

    console.log('Trying Grafana proxy API:', proxyUrl.toString());

    try {
      const response = await fetch(proxyUrl.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...this.getAuthHeaders()
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Grafana proxy API error response:', errorText);
        
        // Fallback to the original ds/query approach
        return this.queryLogsDS(query, startTime, endTime);
      }

      const data = await response.json();
      console.log('Grafana proxy response structure:', JSON.stringify(data, null, 2));
      
      const logs: string[] = [];

      // Handle Loki response format
      if (data.data && data.data.result) {
        for (const stream of data.data.result) {
          if (stream.values) {
            for (const [timestamp, logLine] of stream.values) {
              logs.push(logLine);
            }
          }
        }
      }

      console.log(`Extracted ${logs.length} logs from Grafana proxy response`);
      return logs.sort((a, b) => {
        // Sort by timestamp if possible
        const timestampA = this.extractTimestamp(a);
        const timestampB = this.extractTimestamp(b);
        return timestampA.getTime() - timestampB.getTime();
      });

    } catch (error) {
      console.error('Grafana proxy API failed, trying fallback:', error);
      return this.queryLogsDS(query, startTime, endTime);
    }
  }

  /**
   * Fallback method using the original ds/query approach
   */
  private async queryLogsDS(query: string, startTime?: Date, endTime?: Date): Promise<string[]> {
    const url = new URL(`${this.config.baseUrl}/api/ds/query`);
    
    // For historical queries, use proper time range format
    const now = new Date();
    const from = startTime || new Date(now.getTime() - 24 * 60 * 60 * 1000); // Default to 24h ago
    const to = endTime || now;
    
    const queryBody = {
      queries: [{
        datasource: {
          uid: this.config.datasourceUid,
          type: 'loki'
        },
        expr: query,
        queryType: 'range',
        refId: 'A',
        maxLines: 1000,
        // Use epoch timestamps in milliseconds for Grafana
        range: {
          from: from.getTime().toString(),
          to: to.getTime().toString()
        }
      }],
      // Add global time range for the query
      range: {
        from: from.toISOString(),
        to: to.toISOString()
      }
    };

    console.log('Sending Grafana ds/query:', JSON.stringify(queryBody, null, 2));

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeaders()
      },
      body: JSON.stringify(queryBody)
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Grafana ds/query API error response:', errorText);
      throw new Error(`Grafana API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    console.log('Grafana ds/query response structure:', JSON.stringify(data, null, 2));
    
    const logs: string[] = [];

    // Handle the actual Grafana response format: {"results":{"A":{"status":200,"frames":[...]}}}
    if (data.results) {
      // results is an object with keys like "A", "B", etc.
      for (const [key, result] of Object.entries(data.results)) {
        console.log(`Processing result ${key}:`, result);
        
        if (result && typeof result === 'object' && 'frames' in result) {
          const frames = (result as any).frames;
          if (Array.isArray(frames)) {
            for (const frame of frames) {
              const frameLogs = this.extractLogsFromFrame(frame);
              logs.push(...frameLogs);
            }
          }
        }
      }
    }

    console.log(`Extracted ${logs.length} logs from Grafana ds/query response`);
    return logs.sort((a, b) => {
      // Sort by timestamp if possible
      const timestampA = this.extractTimestamp(a);
      const timestampB = this.extractTimestamp(b);
      return timestampA.getTime() - timestampB.getTime();
    });
  }

  /**
   * Alternative: Use Grafana's websocket for real-time streaming
   */
  connectWebSocket(query: string, onMessage: (log: string) => void): WebSocket {
    const wsUrl = this.config.baseUrl.replace(/^https?/, 'ws') + '/api/live/ws';
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      console.log('Connected to Grafana WebSocket');
      // Subscribe to log stream
      ws.send(JSON.stringify({
        id: 1,
        type: 'subscribe',
        channel: `ds/${this.config.datasourceUid}`,
        data: { query }
      }));
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'message' && data.message) {
          // Extract log lines from WebSocket message
          if (data.message.frames) {
            for (const frame of data.message.frames) {
              const logs = this.extractLogsFromFrame(frame);
              logs.forEach(onMessage);
            }
          }
        }
      } catch (e) {
        console.warn('Failed to parse WebSocket message:', event.data);
      }
    };

    ws.onerror = (error) => {
      console.error('Grafana WebSocket error:', error);
    };

    return ws;
  }

  private extractLogsFromFrame(frame: any): string[] {
    const logs: string[] = [];
    
    if (!frame.data || !frame.data.values) {
      console.log('No data or values in frame:', JSON.stringify(frame, null, 2));
      return logs;
    }

    const values = frame.data.values;
    console.log('Frame values structure:', values.map((v: any) => ({ length: v?.length, sample: v?.[0] })));
    
    // Grafana Loki returns data in columns
    // Look for timestamp and message columns using schema
    let timestampIndex = -1;
    let messageIndex = -1;

    if (frame.schema && frame.schema.fields) {
      frame.schema.fields.forEach((field: any, index: number) => {
        console.log(`Field ${index}: ${field.name} (type: ${field.type})`);
        if (field.name === 'Time' || field.type === 'time') {
          timestampIndex = index;
        } else if (field.name === 'Line' || field.name === 'Message') {
          messageIndex = index;
        }
      });
    }

    // If data arrays are empty, no logs to process
    if (values.every((arr: any[]) => arr.length === 0)) {
      console.log('All value arrays are empty - no logs found');
      return logs;
    }

    // If we found the message column and it has data
    if (messageIndex >= 0 && values[messageIndex] && values[messageIndex].length > 0) {
      console.log(`Found ${values[messageIndex].length} log messages`);
      for (let i = 0; i < values[messageIndex].length; i++) {
        const message = values[messageIndex][i];
        if (typeof message === 'string' && message.trim()) {
          logs.push(message);
        }
      }
    } else {
      console.log('No message column found or no messages available');
    }

    return logs;
  }

  private extractTimestamp(logLine: string): Date {
    // Try to extract timestamp from log line
    const isoMatch = logLine.match(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+)/);
    if (isoMatch) {
      return new Date(isoMatch[1]);
    }

    const simpleMatch = logLine.match(/(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})/);
    if (simpleMatch) {
      return new Date(simpleMatch[1]);
    }

    return new Date(); // Fallback to current time
  }

  private getAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};

    if (this.config.apiKey) {
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    } else if (this.config.username && this.config.password) {
      const auth = btoa(`${this.config.username}:${this.config.password}`);
      headers['Authorization'] = `Basic ${auth}`;
    }

    return headers;
  }

  stop() {
    if (this.controller) {
      this.controller.abort();
    }
  }
} 