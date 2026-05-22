import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { adminsApi, type Admin } from '@/api/client';
import { DataTable } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { Card, CardHeader, CardBody, CardFooter } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { formatDate } from '@/lib/utils';
import { RefreshCw, Plus, Search, Shield } from 'lucide-react';

export function Admins() {
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [form, setForm] = useState({ username: '', telegramId: '' });
  const [saving, setSaving] = useState(false);

  const loadAdmins = () => {
    setLoading(true);
    setError(null);
    adminsApi.list().then((data) => {
      setAdmins(data.data);
    }).catch(err => {
      setError(err.response?.data?.error?.message || 'Failed to load admins');
    }).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAdmins();
  }, []);

  const handleCreate = async () => {
    if (!form.username.trim()) return;
    setSaving(true);
    try {
      await adminsApi.create({ username: form.username, telegramId: form.telegramId });
      toast.success('Admin created successfully');
      setShowModal(false);
      setForm({ username: '', telegramId: '' });
      loadAdmins();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to create admin');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await adminsApi.delete(confirmDelete);
      toast.success('Admin deleted');
      setConfirmDelete(null);
      loadAdmins();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to delete admin');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admins"
        description={`${admins.length} administrators`}
        actions={
          <Button onClick={() => setShowModal(true)}>
            <Plus className="w-4 h-4" />
            Add Admin
          </Button>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={loadAdmins} />
      ) : (
        <DataTable
          columns={[
            { key: 'username', header: 'Username' },
            { key: 'role', header: 'Role' },
            { key: 'telegramId', header: 'Telegram ID', render: (row) => row.telegramId || '-' },
            { key: 'createdAt', header: 'Created', render: (row) => formatDate(row.createdAt) },
          ]}
          data={admins}
          loading={loading}
          emptyMessage="No admins configured"
          rowActions={(row) => (
            <button
              onClick={(e) => { e.stopPropagation(); setConfirmDelete(row.id); }}
              className="text-xs text-red-400 hover:text-red-300 border border-red-400/30 rounded px-2 py-1 hover:bg-red-400/10 transition-colors"
            >
              Remove
            </button>
          )}
        />
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative bg-[#1a1d2e] rounded-xl border border-[#2d3348] p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-semibold text-[#f0f0f0] mb-4">Add Admin</h3>
            <div className="space-y-4">
              <TextInput
                label="Username"
                value={form.username}
                onChange={(e) => setForm(prev => ({ ...prev, username: e.target.value }))}
                placeholder="admin_username"
              />
              <TextInput
                label="Telegram ID (optional)"
                value={form.telegramId}
                onChange={(e) => setForm(prev => ({ ...prev, telegramId: e.target.value }))}
                placeholder="123456789"
              />
            </div>
            <div className="flex gap-3 justify-end mt-6">
              <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button onClick={handleCreate} loading={saving} disabled={!form.username}>Create</Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={handleDelete}
        title="Remove Admin"
        description="Are you sure you want to remove this admin? This action cannot be undone."
        confirmText="Remove"
        variant="danger"
      />
    </div>
  );
}