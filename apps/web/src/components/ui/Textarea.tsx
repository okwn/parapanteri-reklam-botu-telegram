import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, hint, id, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');

    return (
      <div className="space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-[#8b92a5]">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={inputId}
          className={cn(
            'w-full px-3 py-2 bg-[#16192b] border rounded-lg text-[#f0f0f0] placeholder-[#4a4f5e]',
            'focus:outline-none focus:ring-2 focus:ring-[#f59e0b] focus:border-transparent',
            'transition-colors duration-150 resize-none',
            error ? 'border-red-500' : 'border-[#2d3348]',
            className
          )}
          {...props}
        />
        {error && <p className="text-xs text-red-400">{error}</p>}
        {hint && !error && <p className="text-xs text-[#8b92a5]">{hint}</p>}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';