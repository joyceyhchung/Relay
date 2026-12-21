import { scenarios } from '../domain/demo.ts';
import type { Delivery } from '../domain/notifications.ts';

type Props = { onEmit: (index: number) => void; onReplay: () => void; canReplay: boolean; deliveries: Delivery[] };

// A manual, deterministic event simulator makes routing behavior reproducible
// during a recruiter demo rather than introducing unpredictable random timers.
export function DeliveryLab({ onEmit, onReplay, canReplay, deliveries }: Props) {
  return <section className="panel" aria-labelledby="lab-heading">
    <h2 id="lab-heading">Event simulator</h2>
    <p className="hint">Send a fictional event through the routing rules. No external messages are sent.</p>
    <div className="event-buttons">
      {scenarios.map((scenario, index) => <button key={scenario.topic} className="outline" onClick={() => onEmit(index)}>{scenario.topic}</button>)}
      <button className="outline" disabled={!canReplay} onClick={onReplay}>Replay last event</button>
    </div>
    <h3 className="log-heading">Recent routing decisions</h3>
    {deliveries.length ? <ul className="log">{deliveries.map(delivery => <li key={delivery.id}>
      <strong>{delivery.title}</strong>
      <div><span className="passed">Routed:</span> {delivery.routed.join(', ') || 'None'}</div>
      <div className="meta">Suppressed: {delivery.suppressed.join(', ') || 'None'}</div>
    </li>)}</ul> : <p className="hint">Send an event to inspect its routing decision.</p>}
  </section>;
}
