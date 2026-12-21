import { useEffect } from 'react';
import { scenarios } from '../domain/demo';
import type { Toast } from '../firebase/useLiveNotifications';
import type { useLiveNotifications } from '../firebase/useLiveNotifications';

type Props = ReturnType<typeof useLiveNotifications>;
export function LivePanel({ ready, busy, sending, key, connection, result, syncError, connect, send, configured }: Props) {
  return <section className="panel" aria-labelledby="live-heading">
    <div className="section-heading live-heading"><h2 id="live-heading">Live notifications</h2>
      <span className={'connection-badge ' + (ready ? 'connected' : '')}>{ready ? 'Connected' : 'Not connected'}</span></div>
    <p className="hint" role="status">{connection}</p>
    {!ready && <button className="primary" disabled={busy || !configured} onClick={() => void connect()}>{busy ? 'Connecting…' : 'Enable browser push'}</button>}
    {ready && <>
      <p className="hint">Send a real FCM event to this browser. Your push and in-app preferences apply; email stays simulated.</p>
      <div className="event-buttons">
        {scenarios.map((scenario, index) => <button className="outline" key={scenario.topic} disabled={sending} onClick={() => void send(index)}>Send {scenario.topic.toLowerCase()}</button>)}
      </div>
      {key && <details className="installation"><summary>Test delivery while Relay is closed</summary>
        <p>Keep the local API running. Copy one command into a terminal, close the tab, then run it.</p>
        <code>npm run send -- {key} 1</code>
      </details>}
    </>}
    {result && <p className="hint live-result" role="status">{result}</p>}
    {syncError && <p className="hint" role="status">{syncError}</p>}
  </section>;
}

// Each toast owns its timer; unmounting clears it, so repeated events and
// navigation never leave timers dispatching into removed components.
function NotificationToast({ toast, dismiss }: { toast: Toast; dismiss: (id: string) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), 7000);
    return () => clearTimeout(timer);
  }, [toast.id, dismiss]);
  return <div className="toast"><span className="glyph" aria-hidden="true">✉</span>
    <div className="toast-content"><div className="meta">New notification</div><strong>{toast.title}</strong><p>{toast.body}</p></div>
    <button className="quiet" aria-label="Dismiss toast" onClick={() => dismiss(toast.id)}>×</button>
  </div>;
}
export function ToastStack({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: string) => void }) {
  return <div className="toast-stack" role="region" aria-label="Notification toasts" aria-live="polite">
    {toasts.map(toast => <NotificationToast key={toast.id} toast={toast} dismiss={dismiss} />)}
  </div>;
}
