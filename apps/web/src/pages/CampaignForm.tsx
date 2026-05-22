import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { campaignsApi, groupsApi, type Group } from '@/api/client';
import { campaignSchema } from '@/lib/schemas';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { Textarea } from '@/components/ui/Textarea';
import { Select } from '@/components/ui/Select';
import { DateTimeInput } from '@/components/ui/DateTimeInput';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { formatDateTime } from '@/lib/utils';
import { Send, ArrowLeft } from 'lucide-react';

interface CampaignFormState {
  name: string;
  message: string;
  targetGroupId: string;
  scheduledAt: string;
  interval: 'once' | 'hourly' | 'daily' | 'weekly';
  isActive: boolean;
  mediaFileId: string;
  mediaType: 'IMAGE' | 'VIDEO' | 'DOCUMENT' | '';
  buttonText: string;
  buttonUrl: string;
  parseMode: 'NONE' | 'MARKDOWN' | 'HTML';
}

export function CampaignForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;

  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(isEdit);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<CampaignFormState>({
    name: '',
    message: '',
    targetGroupId: '',
    scheduledAt: '',
    interval: 'once',
    isActive: true,
    mediaFileId: '',
    mediaType: '',
    buttonText: '',
    buttonUrl: '',
    parseMode: 'NONE',
  });
  const [testPhone, setTestPhone] = useState('');
  const [testSending, setTestSending] = useState(false);

  useEffect(() => {
    groupsApi.list({ limit: 100 }).then((data) => setGroups(data.data)).catch(() => {});
    if (isEdit && id) {
      campaignsApi.get(id).then((data) => {
        const c = data.data;
        setForm({
          name: c.name || '',
          message: c.message || '',
          targetGroupId: c.targetGroupId || '',
          scheduledAt: c.scheduledAt || '',
          interval: c.interval || 'once',
          isActive: c.isActive ?? true,
          mediaFileId: c.mediaFileId || '',
          mediaType: c.mediaType || '',
          buttonText: c.buttonText || '',
          buttonUrl: c.buttonUrl || '',
          parseMode: c.parseMode || 'NONE',
        });
      }).catch(() => toast.error('Failed to load campaign')).finally(() => setFetching(false));
    }
  }, [id]);

  const validate = () => {
    const result = campaignSchema.safeParse(form);
    if (!result.success) {
      const newErrors: Record<string, string> = {};
      result.error.issues.forEach((e: any) => {
        if (e.path[0]) newErrors[String(e.path[0])] = e.message;
      });
      setErrors(newErrors);
      return false;
    }
    setErrors({});
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const payload: Record<string, unknown> = { ...form };
      if (!payload.mediaType) {
        delete payload.mediaType;
        delete payload.mediaFileId;
      }
      if (!payload.buttonText) delete payload.buttonText;
      if (!payload.buttonUrl) delete payload.buttonUrl;
      if (isEdit && id) {
        await campaignsApi.update(id, payload);
        toast.success('Campaign updated');
      } else {
        await campaignsApi.create(payload);
        toast.success('Campaign created');
      }
      navigate('/campaigns');
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to save campaign');
    } finally {
      setLoading(false);
    }
  };

  const handleTestSend = async () => {
    if (!isEdit || !id || !testPhone) return;
    setTestSending(true);
    try {
      await campaignsApi.testSend(id, testPhone);
      toast.success('Test send initiated');
      setTestPhone('');
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to send test');
    } finally {
      setTestSending(false);
    }
  };

  const updateForm = (key: keyof CampaignFormState, value: string | boolean | '') => {
    setForm(prev => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors(prev => ({ ...prev, [key]: '' }));
  };

  const groupOptions = groups.map(g => ({ value: g.id, label: g.name }));
  const intervalOptions = [
    { value: 'once', label: 'Once' },
    { value: 'hourly', label: 'Hourly' },
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
  ];

  if (fetching) {
    return (
      <div className="space-y-6 max-w-4xl">
        <PageHeader title={isEdit ? 'Edit Campaign' : 'Create Campaign'} />
        <div className="bg-[#1a1d2e] rounded-xl p-6 border border-[#2d3348] animate-pulse h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title={isEdit ? 'Edit Campaign' : 'Create Campaign'}
        breadcrumbs={[
          { label: 'Campaigns', href: '/campaigns' },
          { label: isEdit ? 'Edit' : 'New' },
        ]}
        actions={
          <Button variant="ghost" onClick={() => navigate('/campaigns')}>
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-[#f0f0f0]">Campaign Details</h3>
          </CardHeader>
          <CardBody className="space-y-4">
            <TextInput
              label="Campaign Name *"
              value={form.name}
              onChange={(e) => updateForm('name', e.target.value)}
              error={errors.name}
              placeholder="e.g., Weekly Promotion"
            />
            <Select
              label="Target Group *"
              options={groupOptions}
              value={form.targetGroupId}
              onChange={(e) => updateForm('targetGroupId', e.target.value)}
              placeholder="Select a group"
              error={errors.targetGroupId}
            />
            <Textarea
              label="Message *"
              value={form.message}
              onChange={(e) => updateForm('message', e.target.value)}
              rows={6}
              error={errors.message}
              placeholder="Enter your message content..."
            />
            <p className="text-xs text-[#8b92a5]">{form.message.length} / 4096 characters</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-[#f0f0f0]">Media & Formatting</h3>
          </CardHeader>
          <CardBody className="space-y-4">
            <Select
              label="Media Type"
              options={[
                { value: '', label: 'None' },
                { value: 'IMAGE', label: 'Photo (IMAGE)' },
                { value: 'VIDEO', label: 'Video (VIDEO)' },
                { value: 'DOCUMENT', label: 'Document (DOCUMENT)' },
              ]}
              value={form.mediaType}
              onChange={(e) => updateForm('mediaType', e.target.value as any)}
            />
            {form.mediaType && (
              <TextInput
                label="File ID *"
                value={form.mediaFileId}
                onChange={(e) => updateForm('mediaFileId', e.target.value)}
                placeholder="Telegram file_id from bot API"
              />
            )}
            <Select
              label="Parse Mode"
              options={[
                { value: 'NONE', label: 'Plain Text (default)' },
                { value: 'MARKDOWN', label: 'Markdown' },
                { value: 'HTML', label: 'HTML' },
              ]}
              value={form.parseMode}
              onChange={(e) => updateForm('parseMode', e.target.value as any)}
            />
            <TextInput
              label="Button Text"
              value={form.buttonText}
              onChange={(e) => updateForm('buttonText', e.target.value)}
              placeholder="e.g., View Details"
            />
            <TextInput
              label="Button URL"
              value={form.buttonUrl}
              onChange={(e) => updateForm('buttonUrl', e.target.value)}
              placeholder="https://example.com"
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-[#f0f0f0]">Schedule</h3>
          </CardHeader>
          <CardBody className="space-y-4">
            <Select
              label="Interval"
              options={intervalOptions}
              value={form.interval}
              onChange={(e) => updateForm('interval', e.target.value)}
            />
            <DateTimeInput
              label="Scheduled At"
              value={form.scheduledAt}
              onChange={(e) => updateForm('scheduledAt', e.target.value)}
              min={new Date().toISOString().slice(0, 16)}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-[#f0f0f0]">Preview</h3>
          </CardHeader>
          <CardBody>
            <div className="bg-[#0f1117] rounded-lg p-4 border border-[#2d3348]">
              {form.mediaType && (
                <div className="mb-3 flex items-center gap-2">
                  <span className="inline-block px-2 py-0.5 text-xs font-medium rounded bg-[#2d3348] text-[#8b92a5]">
                    {form.mediaType}
                  </span>
                  {form.mediaFileId && (
                    <span className="text-xs text-[#8b92a5] font-mono truncate max-w-xs">
                      {form.mediaFileId}
                    </span>
                  )}
                </div>
              )}
              {form.message ? (
                <p className="text-[#f0f0f0] whitespace-pre-wrap">{form.message}</p>
              ) : (
                <p className="text-[#8b92a5] italic">Your message will appear here...</p>
              )}
              {form.buttonText && form.buttonUrl && (
                <div className="mt-4 pt-3 border-t border-[#2d3348]">
                  <button
                    type="button"
                    className="px-4 py-2 text-sm font-medium rounded bg-[#2d3348] text-[#f0f0f0] hover:bg-[#3d4458] transition-colors"
                    onClick={() => window.open(form.buttonUrl, '_blank')}
                  >
                    {form.buttonText}
                  </button>
                </div>
              )}
              {form.parseMode !== 'NONE' && (
                <div className="mt-3 flex items-center gap-2">
                  <span className="text-xs text-[#8b92a5]">Parse mode:</span>
                  <span className="inline-block px-2 py-0.5 text-xs font-medium rounded bg-[#2d3348] text-[#8b92a5]">
                    {form.parseMode}
                  </span>
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        <div className="flex items-center gap-3">
          <Button type="submit" loading={loading}>
            {isEdit ? 'Update Campaign' : 'Create Campaign'}
          </Button>
          {isEdit && (
            <div className="flex items-center gap-2 ml-auto">
              <TextInput
                placeholder="+90 5XX XXX XX XX"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                className="w-48"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={handleTestSend}
                loading={testSending}
                disabled={!testPhone}
              >
                <Send className="w-4 h-4" />
                Test
              </Button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}