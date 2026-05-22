import React, { type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { TableSkeleton } from './LoadingState';

export interface Column<T> {
  key: string;
  header: string;
  width?: string;
  render?: (row: T) => ReactNode;
}

interface DataTableProps<T extends { id: string }> {
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => ReactNode;
  className?: string;
}

export function DataTable<T extends { id: string }>({
  columns,
  data,
  loading = false,
  emptyMessage = 'No data available',
  onRowClick,
  rowActions,
  className,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <div className={cn('bg-[#1a1d2e] rounded-xl border border-[#2d3348] overflow-hidden', className)}>
        <TableSkeleton rows={8} cols={columns.length} />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="bg-[#1a1d2e] rounded-xl border border-[#2d3348] p-12 text-center">
        <svg className="w-12 h-12 mx-auto text-[#8b92a5] mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
        </svg>
        <p className="text-[#8b92a5]">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className={cn('bg-[#1a1d2e] rounded-xl border border-[#2d3348] overflow-hidden', className)}>
      <table className="w-full">
        <thead>
          <tr className="border-b border-[#2d3348]">
            {columns.map(col => (
              <th key={col.key} className="px-6 py-4 text-left text-xs font-medium text-[#8b92a5] uppercase tracking-wider">
                {col.header}
              </th>
            ))}
            {rowActions && <th className="px-6 py-4 text-right text-xs font-medium text-[#8b92a5] uppercase tracking-wider">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr
              key={row.id}
              className={cn(
                'border-b border-[#2d3348] last:border-0 transition-colors',
                onRowClick ? 'cursor-pointer hover:bg-[#252836]' : ''
              )}
              onClick={() => onRowClick?.(row)}
            >
              {columns.map(col => (
                <td key={col.key} className="px-6 py-4 text-sm text-[#f0f0f0]">
                  {col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? '')}
                </td>
              ))}
              {rowActions && (
                <td className="px-6 py-4 text-right" onClick={e => e.stopPropagation()}>
                  {rowActions(row)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}