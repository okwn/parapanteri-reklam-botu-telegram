import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { dashboardApi, type DashboardStats, type Campaign } from '@/api/client';
import { StatCard } from '@/components/StatCard';
import { DataTable } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { CardSkeleton } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { formatDate } from '@/lib/utils';
import { RefreshCw, PlayCircle, PauseCircle, Send, AlertTriangle, Users, Zap } from 'lucide-react';

export function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentCampaigns, setRecentCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    setError(null);
    Promise.all([
      dashboardApi.stats(),
      dashboardApi.recentCampaigns(),
    ]).then(([statsData, campaignsData]) => {
      setStats(statsData.data);
      setRecentCampaigns(campaignsData.data);
    }).catch(err => {
      setError(err.response?.data?.error?.message || 'Failed to load dashboard');
    }).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Overview" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <CardSkeleton key={i} className="h-32" />)}
        </div>
        <CardSkeleton className="h-64" />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="System status and key metrics"
        actions={
          <Button variant="secondary" size="sm" onClick={loadData}>
            <RefreshCw className="w-4 h-4" />
            Refresh
          </Button>
        }
      />

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="Active Campaigns"
          value={stats?.activeCampaigns || 0}
          icon={<PlayCircle className="w-6 h-6" />}
          color="text-green-400"
          trend={`of ${stats?.totalCampaigns || 0} total`}
        />
        <StatCard
          title="Paused Campaigns"
          value={stats?.pausedCampaigns || 0}
          icon={<PauseCircle className="w-6 h-6" />}
          color="text-yellow-400"
        />
        <StatCard
          title="Sent Today"
          value={stats?.totalSentToday || 0}
          icon={<Send className="w-6 h-6" />}
          color="text-blue-400"
        />
        <StatCard
          title="Failed"
          value={stats?.failedDeliveries || 0}
          icon={<AlertTriangle className="w-6 h-6" />}
          color="text-red-400"
        />
      </div>

      {/* Quick Actions */}
      <div className="bg-[#1a1d2e] rounded-xl border border-[#2d3348] p-6">
        <h2 className="text-lg font-semibold text-[#f0f0f0] mb-4">Quick Actions</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/campaigns/new"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#f59e0b] hover:bg-[#d97706] text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Zap className="w-4 h-4" />
            Create Campaign
          </Link>
          <Link
            to="/groups"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#252836] hover:bg-[#2d3348] text-[#f0f0f0] rounded-lg text-sm font-medium transition-colors border border-[#2d3348]"
          >
            <Users className="w-4 h-4" />
            Manage Groups
          </Link>
          <Link
            to="/scheduler"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#252836] hover:bg-[#2d3348] text-[#f0f0f0] rounded-lg text-sm font-medium transition-colors border border-[#2d3348]"
          >
            Check Scheduler
          </Link>
        </div>
      </div>

      {/* Recent Campaigns */}
      <div className="bg-[#1a1d2e] rounded-xl border border-[#2d3348] p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-[#f0f0f0]">Recent Campaigns</h2>
          <Link
            to="/campaigns"
            className="text-sm text-[#f59e0b] hover:text-[#d97706] font-medium transition-colors"
          >
            View all →
          </Link>
        </div>
        <DataTable
          columns={[
            { key: 'name', header: 'Name' },
            {
              key: 'status',
              header: 'Status',
              render: (row) => <StatusBadge status={row.status} />
            },
            {
              key: 'stats',
              header: 'Sent / Delivered',
              render: (row) => row.stats
                ? `${row.stats.delivered}/${row.stats.totalSent}`
                : '-'
            },
            {
              key: 'createdAt',
              header: 'Created',
              render: (row) => formatDate(row.createdAt)
            },
          ]}
          data={recentCampaigns}
          emptyMessage="No campaigns yet"
          onRowClick={(row) => {}}
          rowActions={(row) => (
            <Link
              to={`/campaigns/${row.id}`}
              className="text-xs text-[#8b92a5] hover:text-[#f0f0f0] border border-[#2d3348] rounded px-2 py-1 hover:bg-[#252836] transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              View
            </Link>
          )}
        />
      </div>
    </div>
  );
}