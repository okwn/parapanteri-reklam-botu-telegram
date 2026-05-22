import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { settingsApi, type Settings } from '@/api/client';
import { PageHeader } from '@/components/ui/PageHeader';
import { TextInput } from '@/components/ui/TextInput';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { LoadingState, CardSkeleton } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';

const TIMEZONES = [
  { value: 'Europe/Istanbul', label: 'Europe/Istanbul (TR)' },
  { value: 'UTC', label: 'UTC' },
  { value: 'Europe/London', label: 'Europe/London' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin' },
  { value: 'America/New_York', label: 'America/New_York' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo' },
];

const INTERVALS = [
  { value: 'hourly', label: 'Hourly' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
];

export function Settings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    globalRateLimit: 30,
    defaultInterval: 'daily' as 'hourly' | 'daily' | 'weekly',
    defaultTimezone: 'Europe/Istanbul',
    failureRetryAttempts: 3,
    failureRetryDelay: 300,
  });

  const loadSettings = () => {
    setLoading(true);
    setError(null);
    settingsApi.get().then((data) => {
      setSettings(data.data);
      setForm({
        globalRateLimit: data.data.globalRateLimit,
        defaultInterval: data.data.defaultInterval,
        defaultTimezone: data.data.defaultTimezone,
        failureRetryAttempts: data.data.failureRetryAttempts,
        failureRetryDelay: data.data.failureRetryDelay,
      });
    }).catch(err => {
      setError(err.response?.data?.error?.message || 'Failed to load settings');
    }).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await settingsApi.update(form);
      toast.success('Settings saved successfully');
      loadSettings();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Settings" />
        <CardSkeleton className="h-48" />
        <CardSkeleton className="h-32" />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadSettings} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure messaging behavior and scheduler"
      />

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-[#f0f0f0]">Rate Limits</h3>
          </CardHeader>
          <CardBody className="space-y-4">
            <TextInput
              label="Global Rate Limit (ms between sends)"
              type="number"
              min="1"
              max="1000"
              value={form.globalRateLimit}
              onChange={(e) => setForm(prev => ({ ...prev, globalRateLimit: parseInt(e.target.value) || 30 }))}
              hint="Minimum delay between message sends across all campaigns"
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-[#f0f0f0]">Defaults</h3>
          </CardHeader>
          <CardBody className="space-y-4">
            <Select
              label="Default Interval"
              options={INTERVALS}
              value={form.defaultInterval}
              onChange={(e) => setForm(prev => ({ ...prev, defaultInterval: e.target.value as any }))}
              hint="Default scheduling interval for new campaigns"
            />
            <Select
              label="Default Timezone"
              options={TIMEZONES}
              value={form.defaultTimezone}
              onChange={(e) => setForm(prev => ({ ...prev, defaultTimezone: e.target.value }))}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-[#f0f0f0]">Failure Handling</h3>
          </CardHeader>
          <CardBody className="space-y-4">
            <TextInput
              label="Retry Attempts"
              type="number"
              min="0"
              max="10"
              value={form.failureRetryAttempts}
              onChange={(e) => setForm(prev => ({ ...prev, failureRetryAttempts: parseInt(e.target.value) || 0 }))}
              hint="Number of retry attempts after a failed send"
            />
            <TextInput
              label="Retry Delay (seconds)"
              type="number"
              min="1"
              max="3600"
              value={form.failureRetryDelay}
              onChange={(e) => setForm(prev => ({ ...prev, failureRetryDelay: parseInt(e.target.value) || 300 }))}
              hint="Delay in seconds before retrying a failed send"
            />
          </CardBody>
        </Card>

        <div className="flex justify-end">
          <Button onClick={handleSave} loading={saving}>
            Save Changes
          </Button>
        </div>
      </div>
    </div>
  );
}