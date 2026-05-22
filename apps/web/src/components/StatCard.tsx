import React from 'react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  color?: string;
  trend?: string;
  className?: string;
}

export function StatCard({ title, value, icon, color = 'text-[#f59e0b]', trend, className }: StatCardProps) {
  return (
    <div className={cn('bg-[#1a1d2e] rounded-xl p-5 border border-[#2d3348] hover:border-[#3d4460] transition-colors', className)}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-[#8b92a5] truncate">{title}</p>
          <p className="text-3xl font-bold text-[#f0f0f0] mt-1.5">{value}</p>
          {trend && <p className="text-xs text-[#8b92a5] mt-1.5">{trend}</p>}
        </div>
        <div className={cn('p-2 rounded-lg bg-[#252836]', color)}>
          {icon}
        </div>
      </div>
    </div>
  );
}