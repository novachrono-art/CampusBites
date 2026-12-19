import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

const TONE_META = {
  success: {
    icon: CheckCircle2,
    border: 'border-veg/30',
    iconColor: 'text-veg',
  },
  error: {
    icon: AlertCircle,
    border: 'border-sold-out/30',
    iconColor: 'text-sold-out',
  },
  info: {
    icon: Info,
    border: 'border-border-strong',
    iconColor: 'text-primary',
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idCounterRef = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ message, tone = 'info', durationMs = 3500 }) => {
      if (!message) return;
      idCounterRef.current += 1;
      const id = `toast_${idCounterRef.current}`;

      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      if (durationMs > 0) {
        window.setTimeout(() => {
          dismiss(id);
        }, durationMs);
      }
    },
    [dismiss]
  );

  const value = useMemo(() => ({ showToast, dismiss }), [showToast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 md:bottom-6 md:left-auto md:right-6 md:translate-x-0"
      >
        {toasts.map((toast) => {
          const meta = TONE_META[toast.tone] || TONE_META.info;
          const Icon = meta.icon;
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-center gap-3 rounded-lg border bg-surface px-4 py-3 text-sm text-ink shadow-[0_8px_24px_rgba(27,67,50,0.12)] ${meta.border}`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${meta.iconColor}`} aria-hidden="true" />
              <span className="flex-1 leading-snug">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
