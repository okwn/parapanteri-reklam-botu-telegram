import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { groupsApi, type Group } from '@/api/client';
import { DataTable } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Pagination } from '@/components/ui/Pagination';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Card, CardHeader, CardBody, CardFooter } from '@/components/ui/Card';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { formatDate } from '@/lib/utils';
import { RefreshCw, Plus, Search, Users } from 'lucide-react';

export function Groups() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState<{ id: string; open: boolean; isActive: boolean }>({ id: '', open: false, isActive: true });
  const [actionLoading, setActionLoading] = useState(false);
  const [form, setForm] = useState({ name: '', telegramGroupId: '' });
  const [saving, setSaving] = useState(false);

  const loadGroups = () => {
    setLoading(true);
    setError(null);
    groupsApi.list({ page, limit: 20, search }).then((data) => {
      setGroups(data.data);
      setTotalPages(data.meta.totalPages);
      setTotal(data.meta.total);
    }).catch(err => {
      setError(err.response?.data?.error?.message || 'Failed to load groups');
    }).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadGroups();
  }, [page, search]);

  const handleToggle = async () => {
    if (!confirmToggle.id) return;
    setActionLoading(true);
    try {
      await groupsApi.toggleActive(confirmToggle.id);
      toast.success(`Group ${confirmToggle.isActive ? 'deactivated' : 'activated'} successfully`);
      setConfirmToggle({ id: '', open: false, isActive: true });
      loadGroups();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to update group');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!form.name.trim() || !form.telegramGroupId.trim()) return;
    setSaving(true);
    try {
      await groupsApi.create({ name: form.name, telegramGroupId: form.telegramGroupId });
      toast.success('Group created successfully');
      setShowModal(false);
      setForm({ name: '', telegramGroupId: '' });
      loadGroups();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to create group');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Groups"
        description={`${total} total groups`}
        actions={
          <Button onClick={() => setShowModal(true)}>
            <Plus className="w-4 h-4" />
            Add Group
          </Button>
        }
      />

      <div className="bg-[#1a1d2e] rounded-xl p-4 border border-[#2d3348]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b92a5]" />
          <input
            type="text"
            placeholder="Search groups..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-10 pr-4 py-2 bg-[#16192b] border border-[#2d3348] rounded-lg text-[#f0f0f0] placeholder-[#8b92a5] focus:outline-none focus:border-[#f59e0b]"
          />
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={loadGroups} />
      ) : (
        <DataTable
          columns={[
            { key: 'name', header: 'Name' },
            { key: 'telegramGroupId', header: 'Telegram ID', render: (row) => <span className="font-mono text-xs text-[#8b92a5]">{row.telegramGroupId}</span> },
            { key: 'memberCount', header: 'Members', render: (row) => row.memberCount || '-' },
            { key: 'isActive', header: 'Status', render: (row) => <StatusBadge status={row.isActive ? 'ACTIVE' : 'PAUSED'} /> },
            { key: 'createdAt', header: 'Created', render: (row) => formatDate(row.createdAt) },
          ]}
          data={groups}
          loading={loading}
          emptyMessage="No groups found"
          rowActions={(row) => (
            <button
              onClick={(e) => { e.stopPropagation(); setConfirmToggle({ id: row.id, open: true, isActive: row.isActive }); }}
              className="text-xs text-[#8b92a5] hover:text-[#f0f0f0] border border-[#2d3348] rounded px-2 py-1 hover:bg-[#252836] transition-colors"
            >
              {row.isActive ? 'Deactivate' : 'Activate'}
            </button>
          )}
        />
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-[#8b92a5]">Page {page} of {totalPages}</span>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}

      {/* Add Group Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative bg-[#1a1d2e] rounded-xl border border-[#2d3348] p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-semibold text-[#f0f0f0] mb-4">Add Group</h3>
            <div className="space-y-4">
              <TextInput
                label="Group Name"
                value={form.name}
                onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="e.g., General Chat"
              />
              <TextInput
                label="Telegram Group ID"
                value={form.telegramGroupId}
                onChange={(e) => setForm(prev => ({ ...prev, telegramGroupId: e.target.value }))}
                placeholder="e.g., -1001234567890"
                hint="The Telegram group identifier"
              />
            </div>
            <div className="flex gap-3 justify-end mt-6">
              <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button onClick={handleCreate} loading={saving} disabled={!form.name || !form.telegramGroupId}>
                Create
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmToggle.open}
        onClose={() => setConfirmToggle({ id: '', open: false, isActive: true })}
        onConfirm={handleToggle}
        title={confirmToggle.isActive ? 'Deactivate Group' : 'Activate Group'}
        description={confirmToggle.isActive
          ? 'This group will stop receiving messages. You can reactivate it later.'
          : 'This group will start receiving messages again.'}
        confirmText={confirmToggle.isActive ? 'Deactivate' : 'Activate'}
        variant={confirmToggle.isActive ? 'danger' : 'primary'}
        loading={actionLoading}
      />
    </div>
  );
}