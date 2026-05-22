import { cn } from '@/lib/utils';

interface LoadingStateProps {
  variant?: 'card' | 'table' | 'text' | 'spinner';
  rows?: number;
  className?: string;
}

export function LoadingState({ variant = 'spinner', rows = 5, className }: LoadingStateProps) {
  if (variant === 'spinner') {
    return (
      <div className={cn('flex items-center justify-center py-16', className)}>
        <svg className="animate-spin h-8 w-8 text-[#f59e0b]" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div className={cn('space-y-4', className)}>
        {[...Array(rows)].map((_, i) => (
          <div key={i} className="bg-[#1a1d2e] rounded-xl p-6 animate-pulse">
            <div className="h-4 bg-[#252a3d] rounded w-1/3 mb-3" />
            <div className="h-8 bg-[#252a3d] rounded w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className={cn('space-y-3', className)}>
        <div className="flex gap-4 px-4 py-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-4 bg-[#252a3d] rounded animate-pulse flex-1" />
          ))}
        </div>
        {[...Array(rows)].map((_, i) => (
          <div key={i} className="flex gap-4 px-4 py-4 border-t border-[#2d3348]">
            {[...Array(5)].map((_, j) => (
              <div key={j} className="h-4 bg-[#252a3d] rounded animate-pulse flex-1" />
            ))}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={cn('space-y-2 animate-pulse', className)}>
      <div className="h-4 bg-[#252a3d] rounded w-3/4" />
      <div className="h-4 bg-[#252a3d] rounded w-1/2" />
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-[#2d3348]">
      {[...Array(rows)].map((_, i) => (
        <div key={i} className="flex gap-4 px-4 py-4">
          {[...Array(cols)].map((_, j) => (
            <div key={j} className="h-4 bg-[#252a3d] rounded animate-pulse flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('bg-[#1a1d2e] rounded-xl p-6 animate-pulse', className)}>
      <div className="h-4 bg-[#252a3d] rounded w-1/3 mb-3" />
      <div className="h-8 bg-[#252a3d] rounded w-1/2 mb-2" />
      <div className="h-3 bg-[#252a3d] rounded w-2/3" />
    </div>
  );
}