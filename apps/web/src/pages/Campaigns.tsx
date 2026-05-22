import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { campaignsApi, groupsApi, type Campaign, type Group } from '@/api/client';
import { DataTable } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Pagination } from '@/components/ui/Pagination';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState, CardSkeleton } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { formatDate } from '@/lib/utils';
import { RefreshCw, PlayCircle, PauseCircle, Plus, Search } from 'lucide-react';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export function Campaigns() {
  const navigate = useNavigate();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ status: '', search: '', groupId: '' });

  const [confirmAction, setConfirmAction] = useState<{
    id: string;
    action: 'activate' | 'pause' | 'resume' | 'delete';
    open: boolean;
  }>({ id: '', action: 'activate', open: false });
  const [actionLoading, setActionLoading] = useState(false);

  const loadCampaigns = () => {
    setLoading(true);
    setError(null);
    campaignsApi.list({ page, limit: 20, ...filters }).then((data) => {
      setCampaigns(data.data);
      setTotalPages(data.meta.totalPages);
      setTotal(data.meta.total);
    }).catch(err => {
      setError(err.response?.data?.error?.message || 'Failed to load campaigns');
    }).finally(() => setLoading(false));
  };

  const loadGroups = () => {
    groupsApi.list({ limit: 100 }).then((data) => setGroups(data.data)).catch(() => {});
  };

  useEffect(() => {
    loadCampaigns();
    loadGroups();
  }, [page, filters]);

  const handleQuickAction = async () => {
    if (!confirmAction.id) return;
    setActionLoading(true);
    try {
      const isActive = confirmAction.action === 'activate';
      await campaignsApi.updateStatus(confirmAction.id, isActive);
      toast.success(`Campaign ${confirmAction.action === 'activate' ? 'activated' : confirmAction.action === 'pause' ? 'paused' : 'resumed'} successfully`);
      setConfirmAction({ id: '', action: 'activate', open: false });
      loadCampaigns();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || `Failed to ${confirmAction.action}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaigns"
        description={`${total} total campaigns`}
        actions={
          <Button onClick={() => navigate('/campaigns/new')}>
            <Plus className="w-4 h-4" />
            Create Campaign
          </Button>
        }
      />

      {/* Filters */}
      <div className="bg-[#1a1d2e] rounded-xl p-4 border border-[#2d3348]">
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b92a5]" />
              <input
                type="text"
                placeholder="Search campaigns..."
                value={filters.search}
                onChange={(e) => handleFilterChange('search', e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-[#16192b] border border-[#2d3348] rounded-lg text-[#f0f0f0] placeholder-[#8b92a5] focus:outline-none focus:border-[#f59e0b]"
              />
            </div>
          </div>
          <select
            value={filters.status}
            onChange={(e) => handleFilterChange('status', e.target.value)}
            className="bg-[#16192b] border border-[#2d3348] rounded-lg px-4 py-2 text-[#f0f0f0] focus:outline-none focus:border-[#f59e0b]"
          >
            {STATUS_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <select
            value={filters.groupId}
            onChange={(e) => handleFilterChange('groupId', e.target.value)}
            className="bg-[#16192b] border border-[#2d3348] rounded-lg px-4 py-2 text-[#f0f0f0] focus:outline-none focus:border-[#f59e0b]"
          >
            <option value="">All Groups</option>
            {groups.map(g => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={loadCampaigns}>
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Table */}
      {error ? (
        <ErrorState message={error} onRetry={loadCampaigns} />
      ) : (
        <DataTable
          columns={[
            { key: 'name', header: 'Name' },
            {
              key: 'targetGroup',
              header: 'Group',
              render: (row) => row.targetGroup?.name || '-'
            },
            {
              key: 'status',
              header: 'Status',
              render: (row) => <StatusBadge status={row.status} />
            },
            {
              key: 'stats',
              header: 'Progress',
              render: (row) => row.stats
                ? <span className="text-[#8b92a5]">{row.stats.delivered}/{row.stats.totalSent}</span>
                : '-'
            },
            {
              key: 'createdAt',
              header: 'Created',
              render: (row) => formatDate(row.createdAt)
            },
          ]}
          data={campaigns}
          loading={loading}
          emptyMessage="No campaigns found"
          onRowClick={(row) => {}}
          rowActions={(row) => (
            <div className="flex items-center gap-2 justify-end">
              {row.status === 'DRAFT' && (
                <button
                  onClick={(e) => { e.stopPropagation(); setConfirmAction({ id: row.id, action: 'activate', open: true }); }}
                  className="p-1.5 text-green-400 hover:bg-green-400/10 rounded transition-colors"
                  title="Activate"
                >
                  <PlayCircle className="w-4 h-4" />
                </button>
              )}
              {row.status === 'ACTIVE' && (
                <button
                  onClick={(e) => { e.stopPropagation(); setConfirmAction({ id: row.id, action: 'pause', open: true }); }}
                  className="p-1.5 text-yellow-400 hover:bg-yellow-400/10 rounded transition-colors"
                  title="Pause"
                >
                  <PauseCircle className="w-4 h-4" />
                </button>
              )}
              {row.status === 'PAUSED' && (
                <button
                  onClick={(e) => { e.stopPropagation(); setConfirmAction({ id: row.id, action: 'resume', open: true }); }}
                  className="p-1.5 text-green-400 hover:bg-green-400/10 rounded transition-colors"
                  title="Resume"
                >
                  <PlayCircle className="w-4 h-4" />
                </button>
              )}
              <Link
                to={`/campaigns/${row.id}`}
                onClick={(e) => e.stopPropagation()}
                className="px-3 py-1 text-xs text-[#8b92a5] hover:text-[#f0f0f0] border border-[#2d3348] rounded hover:bg-[#252836] transition-colors"
              >
                View
              </Link>
            </div>
          )}
        />
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8b92a5]">Page {page} of {totalPages}</span>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmAction.open}
        onClose={() => setConfirmAction({ id: '', action: 'activate', open: false })}
        onConfirm={handleQuickAction}
        title={
          confirmAction.action === 'activate' ? 'Activate Campaign' :
          confirmAction.action === 'pause' ? 'Pause Campaign' :
          confirmAction.action === 'resume' ? 'Resume Campaign' : 'Confirm Action'
        }
        description={
          confirmAction.action === 'activate' ? 'This campaign will start sending messages according to its schedule.' :
          confirmAction.action === 'pause' ? 'This campaign will stop sending messages until resumed.' :
          confirmAction.action === 'resume' ? 'This campaign will resume sending messages.' : 'Are you sure?'
        }
        confirmText={
          confirmAction.action === 'activate' ? 'Activate' :
          confirmAction.action === 'pause' ? 'Pause' :
          confirmAction.action === 'resume' ? 'Resume' : 'Confirm'
        }
        variant={confirmAction.action === 'pause' ? 'primary' : 'primary'}
        loading={actionLoading}
      />
    </div>
  );
}