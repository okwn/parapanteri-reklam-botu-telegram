import { cn } from '@/lib/utils';

type Status = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'FAILED' | 'PENDING' | 'DELIVERED' | 'PROCESSING' | 'CANCELLED';

const statusConfig: Record<Status, { label: string; color: string; dot: string }> = {
  DRAFT: { label: 'Draft', color: 'text-gray-400', dot: 'bg-gray-400' },
  ACTIVE: { label: 'Active', color: 'text-green-400', dot: 'bg-green-400' },
  PAUSED: { label: 'Paused', color: 'text-yellow-400', dot: 'bg-yellow-400' },
  COMPLETED: { label: 'Completed', color: 'text-blue-400', dot: 'bg-blue-400' },
  FAILED: { label: 'Failed', color: 'text-red-400', dot: 'bg-red-400' },
  PENDING: { label: 'Pending', color: 'text-yellow-400', dot: 'bg-yellow-400' },
  DELIVERED: { label: 'Delivered', color: 'text-green-400', dot: 'bg-green-400' },
  PROCESSING: { label: 'Processing', color: 'text-blue-400', dot: 'bg-blue-400' },
  CANCELLED: { label: 'Cancelled', color: 'text-gray-400', dot: 'bg-gray-400' },
};

interface StatusBadgeProps {
  status: string;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status as Status] ?? { label: status, color: 'text-gray-400', dot: 'bg-gray-400' };

  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium', config.color, className)}>
      <span className={cn('w-1.5 h-1.5 rounded-full', config.dot)} />
      {config.label}
    </span>
  );
}