import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { postsApi, type Post } from '@/api/client';
import { DataTable } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Pagination } from '@/components/ui/Pagination';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { formatDateTime } from '@/lib/utils';
import { RefreshCw, RotateCcw, Search } from 'lucide-react';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'FAILED', label: 'Failed' },
];

export function Posts() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ status: '', search: '' });
  const [confirmAction, setConfirmAction] = useState<{ id: string; action: 'retry' | 'cancel'; open: boolean }>({ id: '', action: 'retry', open: false });
  const [actionLoading, setActionLoading] = useState(false);

  const loadPosts = () => {
    setLoading(true);
    setError(null);
    postsApi.list({ page, limit: 20, ...filters }).then((data) => {
      setPosts(data.data);
      setTotalPages(data.meta.totalPages);
      setTotal(data.meta.total);
    }).catch(err => {
      setError(err.response?.data?.error?.message || 'Failed to load posts');
    }).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPosts();
  }, [page, filters]);

  const handleAction = async () => {
    if (!confirmAction.id) return;
    setActionLoading(true);
    try {
      if (confirmAction.action === 'retry') {
        await postsApi.retry(confirmAction.id);
        toast.success('Post retry initiated');
      } else {
        await postsApi.cancel(confirmAction.id);
        toast.success('Post cancelled');
      }
      setConfirmAction({ id: '', action: 'retry', open: false });
      loadPosts();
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
        title="Posts"
        description={`${total} total posts`}
        actions={
          <Button variant="secondary" size="sm" onClick={loadPosts}>
            <RefreshCw className="w-4 h-4" />
            Refresh
          </Button>
        }
      />

      <div className="bg-[#1a1d2e] rounded-xl p-4 border border-[#2d3348]">
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b92a5]" />
              <input
                type="text"
                placeholder="Search posts..."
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
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={loadPosts} />
      ) : (
        <DataTable
          columns={[
            { key: 'campaignName', header: 'Campaign' },
            { key: 'groupName', header: 'Group' },
            { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
            { key: 'sentAt', header: 'Sent At', render: (row) => row.sentAt ? formatDateTime(row.sentAt) : '-' },
            { key: 'createdAt', header: 'Created', render: (row) => formatDateTime(row.createdAt) },
            {
              key: 'error',
              header: 'Error',
              render: (row) => row.error ? (
                <span className="text-xs text-red-400 max-w-[200px] truncate block" title={row.error}>
                  {row.error}
                </span>
              ) : '-'
            },
          ]}
          data={posts}
          loading={loading}
          emptyMessage="No posts found"
          rowActions={(row) => (
            <div className="flex items-center gap-2 justify-end">
              {row.status === 'FAILED' && (
                <button
                  onClick={(e) => { e.stopPropagation(); setConfirmAction({ id: row.id, action: 'retry', open: true }); }}
                  className="p-1.5 text-blue-400 hover:bg-blue-400/10 rounded transition-colors"
                  title="Retry"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              {row.status === 'PENDING' && (
                <button
                  onClick={(e) => { e.stopPropagation(); setConfirmAction({ id: row.id, action: 'cancel', open: true }); }}
                  className="p-1.5 text-red-400 hover:bg-red-400/10 rounded transition-colors"
                  title="Cancel"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          )}
        />
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8b92a5]">Page {page} of {totalPages}</span>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}

      <ConfirmDialog
        open={confirmAction.open}
        onClose={() => setConfirmAction({ id: '', action: 'retry', open: false })}
        onConfirm={handleAction}
        title={confirmAction.action === 'retry' ? 'Retry Post' : 'Cancel Post'}
        description={confirmAction.action === 'retry'
          ? 'This will attempt to send the message again.'
          : 'This will cancel the pending post. This action cannot be undone.'}
        confirmText={confirmAction.action === 'retry' ? 'Retry' : 'Cancel'}
        variant={confirmAction.action === 'cancel' ? 'danger' : 'primary'}
        loading={actionLoading}
      />
    </div>
  );
}