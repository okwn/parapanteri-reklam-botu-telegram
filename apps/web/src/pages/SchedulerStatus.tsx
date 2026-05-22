import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { schedulerApi, type SchedulerStatus } from '@/api/client';
import { StatCard } from '@/components/StatCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { LoadingState, CardSkeleton } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { formatDateTime } from '@/lib/utils';
import { RefreshCw, Clock, Lock, Zap, CheckCircle, XCircle, Server } from 'lucide-react';

export function SchedulerStatus() {
  const [status, setStatus] = useState<SchedulerStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = () => {
    setLoading(true);
    setError(null);
    schedulerApi.status().then((data) => {
      setStatus(data.data);
    }).catch(err => {
      setError(err.response?.data?.error?.message || 'Failed to load scheduler status');
    }).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStatus();
    const interval = setInterval(loadStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleTrigger = async () => {
    try {
      const result = await schedulerApi.trigger();
      toast.success(result.message || 'Scheduler triggered');
      loadStatus();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to trigger scheduler');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Scheduler Status" />
        <div className="grid grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => <CardSkeleton key={i} className="h-32" />)}
        </div>
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadStatus} />;
  }

  if (!status) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scheduler Status"
        description="Worker health and queue monitoring"
        actions={
          <div className="flex gap-3">
            <Button variant="secondary" size="sm" onClick={loadStatus}>
              <RefreshCw className="w-4 h-4" />
              Refresh
            </Button>
            <Button size="sm" onClick={handleTrigger}>
              <Zap className="w-4 h-4" />
              Trigger Now
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="Redis"
          value={status.redisConnected ? 'Connected' : 'Disconnected'}
          icon={status.redisConnected ? <CheckCircle className="w-6 h-6 text-green-400" /> : <XCircle className="w-6 h-6 text-red-400" />}
          color={status.redisConnected ? 'text-green-400' : 'text-red-400'}
        />
        <StatCard
          title="Queue Depth"
          value={status.queueDepth}
          icon={<Clock className="w-6 h-6" />}
        />
        <StatCard
          title="Active Locks"
          value={status.activeLocks}
          icon={<Lock className="w-6 h-6 text-yellow-400" />}
          color="text-yellow-400"
        />
        <StatCard
          title="Workers"
          value={status.workers?.length || 0}
          icon={<Server className="w-6 h-6 text-blue-400" />}
          color="text-blue-400"
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-[#f0f0f0]">Last Publish</h3>
          </CardHeader>
          <CardBody>
            {status.lastPublishAt ? (
              <div className="space-y-2">
                <p className="text-sm text-[#8b92a5]">{formatDateTime(status.lastPublishAt)}</p>
                <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm ${
                  status.lastPublishResult?.success
                    ? 'bg-green-400/10 text-green-400'
                    : 'bg-red-400/10 text-red-400'
                }`}>
                  {status.lastPublishResult?.success ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  {status.lastPublishResult?.message || (status.lastPublishResult?.success ? 'Success' : 'Failed')}
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#8b92a5]">No publishes yet</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-[#f0f0f0]">Active Locks</h3>
          </CardHeader>
          <CardBody>
            {status.activeLocks > 0 ? (
              <p className="text-sm text-[#8b92a5]">{status.activeLocks} active locks</p>
            ) : (
              <p className="text-sm text-[#8b92a5]">No active locks</p>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}