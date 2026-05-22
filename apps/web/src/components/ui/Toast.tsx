'use client';

import { Toaster } from 'sonner';

export function ToastProvider() {
  return (
    <Toaster
      position="top-right"
      toastOptions={{
        style: {
          background: '#1a1d2e',
          border: '1px solid #2d3348',
          color: '#f0f0f0',
        },
        classNames: {
          success: 'border-green-500/50',
          error: 'border-red-500/50',
          warning: 'border-yellow-500/50',
          info: 'border-blue-500/50',
        },
      }}
      closeButton
      richColors
    />
  );
}