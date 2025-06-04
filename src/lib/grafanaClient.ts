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
        maxLines: 5000,
        ...(startTime && endTime && {
          range: {
            from: startTime.toISOString(),
            to: endTime.toISOString()
          }
        })
      }]
    };

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.getAuthHeaders()
      },
      body: JSON.stringify(queryBody)
    });

    if (!response.ok) {
      throw new Error(`Grafana API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const logs: string[] = [];

    if (data.results) {
      for (const result of data.results) {
        if (result.frames) {
          for (const frame of result.frames) {
            const frameLogs = this.extractLogsFromFrame(frame);
            logs.push(...frameLogs);
          }
        }
      }
    }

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
    
    if (!frame.data || !frame.data.values) return logs;

    const values = frame.data.values;
    
    // Grafana typically returns data in columns
    // Look for timestamp and message columns
    let timestampIndex = -1;
    let messageIndex = -1;

    if (frame.schema && frame.schema.fields) {
      frame.schema.fields.forEach((field: any, index: number) => {
        if (field.name === 'Time' || field.type === 'time') {
          timestampIndex = index;
        } else if (field.name === 'Line' || field.name === 'Message') {
          messageIndex = index;
        }
      });
    }

    // If we couldn't identify columns, try common patterns
    if (timestampIndex === -1 || messageIndex === -1) {
      if (values.length >= 2) {
        timestampIndex = 0; // Usually first column
        messageIndex = values.length - 1; // Usually last column
      }
    }

    if (timestampIndex >= 0 && messageIndex >= 0 && values[messageIndex]) {
      for (let i = 0; i < values[messageIndex].length; i++) {
        const message = values[messageIndex][i];
        if (typeof message === 'string' && message.trim()) {
          logs.push(message);
        }
      }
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