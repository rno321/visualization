import { GrafanaClient } from '@/lib/grafanaClient';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const testQuery = searchParams.get('query') || '{fly_app_name="my-workflow-project"}';
  
  try {
    // Show what environment variables are being used (without exposing secrets)
    const config = {
      baseUrl: process.env.GRAFANA_URL || 'not-set',
      hasApiKey: !!process.env.GRAFANA_API_KEY,
      hasUsername: !!process.env.GRAFANA_USERNAME,
      datasourceUid: process.env.GRAFANA_DATASOURCE_UID || 'not-set'
    };
    
    console.log('🔧 Grafana Config:', config);
    
    // Test the connection
    const grafanaClient = new GrafanaClient({
      baseUrl: process.env.GRAFANA_URL || 'https://arnoburnuk.grafana.net',
      apiKey: process.env.GRAFANA_API_KEY,
      datasourceUid: process.env.GRAFANA_DATASOURCE_UID || 'grafanacloud-logs',
      username: process.env.GRAFANA_USERNAME,
      password: process.env.GRAFANA_PASSWORD
    });
    
    // Try a simple query
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    
    console.log(`🔧 Testing query: ${testQuery}`);
    console.log(`🔧 Time range: ${oneHourAgo.toISOString()} to ${now.toISOString()}`);
    
    const logs = await grafanaClient.queryLogs(testQuery, oneHourAgo, now);
    
    return Response.json({
      success: true,
      config: config,
      query: testQuery,
      timeRange: {
        from: oneHourAgo.toISOString(),
        to: now.toISOString()
      },
      results: {
        logCount: logs.length,
        sampleLogs: logs.slice(0, 3)
      }
    });
    
  } catch (error) {
    console.error('🔧 Grafana test error:', error);
    
    return Response.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      config: {
        baseUrl: process.env.GRAFANA_URL || 'not-set',
        hasApiKey: !!process.env.GRAFANA_API_KEY,
        hasUsername: !!process.env.GRAFANA_USERNAME,
        datasourceUid: process.env.GRAFANA_DATASOURCE_UID || 'not-set'
      }
    }, { status: 500 });
  }
} 