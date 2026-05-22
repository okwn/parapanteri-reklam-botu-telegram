import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { campaignsApi, groupsApi, type Campaign, type Group } from '@/api/client';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { Textarea } from '@/components/ui/Textarea';
import { Select } from '@/components/ui/Select';
import { DateTimeInput } from '@/components/ui/DateTimeInput';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { LoadingState, CardSkeleton } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { formatDateTime, formatDate } from '@/lib/utils';
import { RefreshCw, PlayCircle, PauseCircle, Send, ArrowLeft } from 'lucide-react';

export function CampaignDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ action: 'pause' | 'resume' | 'test' | null }>({ action: null });
  const [activateConfirm, setActivateConfirm] = useState<{
    open: boolean;
    warnings: string[];
  }>({ open: false, warnings: [] });
  const [actionLoading, setActionLoading] = useState(false);
  const [testPhone, setTestPhone] = useState('');

  const loadCampaign = () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    campaignsApi.get(id).then((data) => {
      setCampaign(data.data);
    }).catch(err => {
      setError(err.response?.data?.error?.message || 'Failed to load campaign');
    }).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCampaign();
  }, [id]);

  const buildWarnings = (c: Campaign): string[] => {
    const warnings: string[] = [];

    if (c.scheduledAt) {
      const scheduled = new Date(c.scheduledAt);
      const now = new Date();
      const hoursUntil = (scheduled.getTime() - now.getTime()) / (1000 * 60 * 60);
      if (hoursUntil > 0 && hoursUntil < 24) {
        warnings.push(`Scheduled to start within ${Math.round(hoursUntil)} hours`);
      }
    }

    if (!c.mediaFileId && !c.mediaType) {
      warnings.push('Campaign has no media — text-only message');
    }

    if (c.interval === 'hourly') {
      warnings.push('Interval is set to hourly — may be too frequent');
    }

    return warnings;
  };

  const handleStatusAction = async () => {
    if (!campaign || !confirmAction.action) return;
    setActionLoading(true);
    try {
      if (confirmAction.action === 'pause') {
        await campaignsApi.updateStatus(campaign.id, false);
        toast.success('Campaign paused');
      } else if (confirmAction.action === 'resume') {
        await campaignsApi.updateStatus(campaign.id, true);
        toast.success('Campaign resumed');
      } else if (confirmAction.action === 'test') {
        if (!testPhone) { toast.error('Phone number required'); setActionLoading(false); return; }
        await campaignsApi.testSend(campaign.id, testPhone);
        toast.success('Test send initiated');
      }
      setConfirmAction({ action: null });
      setTestPhone('');
      loadCampaign();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const handleActivate = async () => {
    if (!campaign) return;
    setActionLoading(true);
    try {
      await campaignsApi.activate(campaign.id);
      toast.success('Campaign activated successfully');
      setActivateConfirm({ open: false, warnings: [] });
      loadCampaign();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to activate campaign');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Campaign Detail" />
        <div className="grid grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => <CardSkeleton key={i} className="h-32" />)}
        </div>
        <CardSkeleton className="h-64" />
      </div>
    );
  }

  if (error || !campaign) {
    return <ErrorState message={error || 'Campaign not found'} onRetry={loadCampaign} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={campaign.name}
        breadcrumbs={[
          { label: 'Campaigns', href: '/campaigns' },
          { label: campaign.name },
        ]}
        actions={
          <div className="flex items-center gap-3">
            <StatusBadge status={campaign.status} />
            <Button variant="secondary" size="sm" onClick={loadCampaign}>
              <RefreshCw className="w-4 h-4" />
            </Button>
            <Link to={`/campaigns/${id}/edit`}>
              <Button size="sm">Edit Campaign</Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardBody>
            <p className="text-sm text-[#8b92a5]">Progress</p>
            <p className="text-2xl font-bold text-[#f0f0f0] mt-1">
              {campaign.stats ? `${campaign.stats.delivered}/${campaign.stats.totalSent}` : '-'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-sm text-[#8b92a5]">Interval</p>
            <p className="text-2xl font-bold text-[#f0f0f0] mt-1">
              {campaign.interval === 'once' ? 'Once' : campaign.interval}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-sm text-[#8b92a5]">Next Send</p>
            <p className="text-sm text-[#f0f0f0] mt-1">
              {campaign.scheduledAt ? formatDateTime(campaign.scheduledAt) : '-'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-sm text-[#8b92a5]">Created</p>
            <p className="text-sm text-[#f0f0f0] mt-1">{formatDate(campaign.createdAt)}</p>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-medium text-[#f0f0f0]">Message Preview</h2>
        </CardHeader>
        <CardBody>
          <div className="bg-[#0f1117] rounded-lg p-4 border border-[#2d3348]">
            {campaign.mediaType && campaign.mediaFileId && (
              <div className="mb-3 flex items-center gap-2">
                <span className="inline-block px-2 py-0.5 text-xs font-medium rounded bg-[#2d3348] text-[#8b92a5]">
                  {campaign.mediaType}
                </span>
                <span className="text-xs text-[#8b92a5] font-mono truncate max-w-xs">
                  {campaign.mediaFileId}
                </span>
              </div>
            )}
            {campaign.message ? (
              <p className="text-[#f0f0f0] whitespace-pre-wrap">{campaign.message}</p>
            ) : (
              <p className="text-[#8b92a5] italic">No message text</p>
            )}
            {campaign.buttonText && campaign.buttonUrl && (
              <div className="mt-4 pt-3 border-t border-[#2d3348]">
                <button
                  type="button"
                  className="px-4 py-2 text-sm font-medium rounded bg-[#2d3348] text-[#f0f0f0] hover:bg-[#3d4458] transition-colors"
                  onClick={() => window.open(campaign.buttonUrl!, '_blank')}
                >
                  {campaign.buttonText}
                </button>
              </div>
            )}
            {campaign.parseMode && campaign.parseMode !== 'NONE' && (
              <div className="mt-3 flex items-center gap-2">
                <span className="text-xs text-[#8b92a5]">Parse mode:</span>
                <span className="inline-block px-2 py-0.5 text-xs font-medium rounded bg-[#2d3348] text-[#8b92a5]">
                  {campaign.parseMode}
                </span>
              </div>
            )}
          </div>
          {campaign.targetGroup && (
            <p className="text-xs text-[#8b92a5] mt-3">Target: {campaign.targetGroup.name}</p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-medium text-[#f0f0f0]">Actions</h2>
        </CardHeader>
        <CardBody className="flex flex-wrap gap-3">
          {campaign.status === 'DRAFT' && (
            <Button onClick={() => setActivateConfirm({ open: true, warnings: buildWarnings(campaign) })}>
              <PlayCircle className="w-4 h-4" />
              Activate
            </Button>
          )}
          {campaign.status === 'ACTIVE' && (
            <Button variant="secondary" onClick={() => setConfirmAction({ action: 'pause' })}>
              <PauseCircle className="w-4 h-4" />
              Pause
            </Button>
          )}
          {campaign.status === 'PAUSED' && (
            <Button onClick={() => setActivateConfirm({ open: true, warnings: buildWarnings(campaign) })}>
              <PlayCircle className="w-4 h-4" />
              Resume
            </Button>
          )}
          <Button variant="ghost" onClick={() => setConfirmAction({ action: 'test' })}>
            <Send className="w-4 h-4" />
            Test Send
          </Button>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmAction.action === 'test'}
        onClose={() => setConfirmAction({ action: null })}
        onConfirm={handleStatusAction}
        title="Test Send"
        description="Enter phone number to send a test message"
        confirmText="Send"
        loading={actionLoading}
      >
        <TextInput
          label="Phone Number"
          value={testPhone}
          onChange={(e) => setTestPhone(e.target.value)}
          placeholder="+90 5XX XXX XX XX"
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmAction.action === 'pause' || confirmAction.action === 'resume'}
        onClose={() => setConfirmAction({ action: null })}
        onConfirm={handleStatusAction}
        title={confirmAction.action === 'pause' ? 'Pause Campaign' : 'Resume Campaign'}
        description={confirmAction.action === 'pause'
          ? 'This campaign will stop sending messages until resumed.'
          : 'This campaign will resume sending messages.'}
        confirmText={confirmAction.action === 'pause' ? 'Pause' : 'Resume'}
        loading={actionLoading}
      />

      <ConfirmDialog
        open={activateConfirm.open}
        onClose={() => setActivateConfirm({ open: false, warnings: [] })}
        onConfirm={handleActivate}
        title="Activate Campaign"
        description="Please review the campaign details before activating."
        confirmText="Activate"
        loading={actionLoading}
      >
        <div className="space-y-3 text-sm">
          <div className="bg-[#16192b] rounded-lg p-3 border border-[#2d3348]">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              <div>
                <span className="text-[#8b92a5]">Campaign</span>
                <p className="text-[#f0f0f0] font-medium">{campaign.name}</p>
              </div>
              <div>
                <span className="text-[#8b92a5]">Target</span>
                <p className="text-[#f0f0f0]">{campaign.targetGroup?.name || campaign.targetGroupId || '-'}</p>
              </div>
              <div>
                <span className="text-[#8b92a5]">Interval</span>
                <p className="text-[#f0f0f0]">
                  {campaign.interval === 'once' ? 'One-time send' : campaign.interval}
                </p>
              </div>
              <div>
                <span className="text-[#8b92a5]">Scheduled</span>
                <p className="text-[#f0f0f0]">
                  {campaign.scheduledAt ? formatDateTime(campaign.scheduledAt) : 'Not scheduled'}
                </p>
              </div>
            </div>
          </div>

          {activateConfirm.warnings.length > 0 && (
            <div className="bg-yellow-900/10 rounded-lg p-3 border border-yellow-900/30">
              <p className="text-yellow-400 font-medium mb-2">Warnings</p>
              <ul className="space-y-1">
                {activateConfirm.warnings.map((w, i) => (
                  <li key={i} className="text-yellow-300 text-xs flex items-start gap-2">
                    <span>⚠️</span>
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </ConfirmDialog>
    </div>
  );
}