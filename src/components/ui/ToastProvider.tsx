import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastVariant = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => undefined });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const remove = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, variant: ToastVariant = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setItems((prev) => [...prev.slice(-3), { id, message, variant }]);
      setTimeout(() => remove(id), 3600);
    },
    [remove],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="no-print fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-elevated text-sm font-medium bg-white dark:bg-slate-900',
              item.variant === 'success' && 'border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200',
              item.variant === 'error' && 'border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200',
              item.variant === 'warning' && 'border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200',
              item.variant === 'info' && 'border-brand-200 dark:border-brand-800 text-brand-900 dark:text-brand-200',
            )}
          >
            {item.variant === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-teal-600" />}
            {item.variant === 'error' && <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />}
            {item.variant === 'warning' && <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />}
            {item.variant === 'info' && <Info className="h-4 w-4 shrink-0 mt-0.5 text-brand-600" />}
            <span className="flex-1 leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => remove(item.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
