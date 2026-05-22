import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { deliveryLogsApi, type DeliveryLog } from '@/api/client';
import { DataTable } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Pagination } from '@/components/ui/Pagination';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { formatDateTime } from '@/lib/utils';
import { RefreshCw, Search } from 'lucide-react';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'FAILED', label: 'Failed' },
];

export function DeliveryLogs() {
  const [logs, setLogs] = useState<DeliveryLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ status: '', search: '' });

  const loadLogs = () => {
    setLoading(true);
    setError(null);
    deliveryLogsApi.list({ page, limit: 50, ...filters }).then((data) => {
      setLogs(data.data);
      setTotalPages(data.meta.totalPages);
      setTotal(data.meta.total);
    }).catch(err => {
      setError(err.response?.data?.error?.message || 'Failed to load delivery logs');
    }).finally(() => setLoading(false));
  };

  useEffect(() => { loadLogs(); }, [page, filters]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery Logs"
        description={`${total} total delivery records`}
        actions={
          <Button variant="secondary" size="sm" onClick={loadLogs}>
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
                placeholder="Search logs..."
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
        <ErrorState message={error} onRetry={loadLogs} />
      ) : (
        <DataTable
          columns={[
            { key: 'groupName', header: 'Group' },
            { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
            { key: 'sentAt', header: 'Sent At', render: (row) => row.sentAt ? formatDateTime(row.sentAt) : '-' },
            { key: 'deliveredAt', header: 'Delivered At', render: (row) => row.deliveredAt ? formatDateTime(row.deliveredAt) : '-' },
            { key: 'retryCount', header: 'Retries', render: (row) => row.retryCount || 0 },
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
          data={logs}
          loading={loading}
          emptyMessage="No delivery logs found"
        />
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8b92a5]">Page {page} of {totalPages}</span>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}