import GrafanaStreamDashboard from '@/components/GrafanaStreamDashboard';

export default function GrafanaPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <GrafanaStreamDashboard 
        grafanaQuery='{fly_app_name="my-workflow-project"}'
        batchSize={20}
        autoStart={true}
      />
    </div>
  );
} 