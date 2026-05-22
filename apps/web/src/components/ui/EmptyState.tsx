import { cn } from '@/lib/utils';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-16 text-center', className)}>
      {icon && <div className="mb-4 text-[#8b92a5]">{icon}</div>}
      <h3 className="text-base font-medium text-[#f0f0f0] mb-1">{title}</h3>
      {description && <p className="text-sm text-[#8b92a5] max-w-sm mb-4">{description}</p>}
      {action && <Button size="sm" onClick={action.onClick}>{action.label}</Button>}
    </div>
  );
}