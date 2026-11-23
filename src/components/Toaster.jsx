import React, { useState, useEffect, useCallback } from 'react';
import { formatLoggerToast } from '../core/errorFormatter';

// ── Toaster Context ──────────────────────────────────────
let _addToast = null;

export const toast = {
  success: (msg) => _addToast?.({ type: 'success', msg }),
  error:   (msg) => _addToast?.({ type: 'error',   msg }),
  warning: (msg) => _addToast?.({ type: 'warning', msg }),
  info:    (msg) => _addToast?.({ type: 'info',     msg }),
};

let _id = 0;

export default function Toaster() {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts(prev => prev.filter(x => x.id !== id));
  }, []);

  _addToast = useCallback((t) => {
    const id = ++_id;
    setToasts(prev => [...prev, { ...t, id }]);
    const duration = t.type === 'error' ? 8500 : 4000;
    setTimeout(() => setToasts(prev => prev.filter(x => x.id !== id)), duration);
  }, []);

  // Listen for orta:error events from Logger
  useEffect(() => {
    const handler = (e) => {
      const formatted = formatLoggerToast(e.detail?.room, e.detail?.tool, e.detail?.message);
      toast.error(formatted);
    };
    window.addEventListener('orta:error', handler);
    return () => window.removeEventListener('orta:error', handler);
  }, []);

  if (!toasts.length) return null;

  return (
    <div className="toaster">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`toast toast-${t.type}`}
          style={{
            maxWidth: t.type === 'error' ? 430 : 360,
            alignItems: 'flex-start',
            lineHeight: 1.45,
          }}
        >
          <span style={{ fontSize: '1.1rem', marginTop: 1 }}>
            {t.type === 'success' ? '✓' : t.type === 'error' ? '✕' : t.type === 'warning' ? '⚠' : 'ℹ'}
          </span>
          <span style={{ flex: 1, whiteSpace: 'pre-line', fontSize: t.type === 'error' ? '0.84rem' : undefined }}>{t.msg}</span>
          {t.type === 'error' && (
            <button
              onClick={() => dismiss(t.id)}
              style={{
                background: 'transparent', border: 'none', color: 'inherit',
                opacity: 0.75, cursor: 'pointer', fontSize: '1rem', padding: '0 2px', lineHeight: 1,
              }}
              aria-label="Close"
            >×</button>
          )}
        </div>
      ))}
    </div>
  );
}
