import { memo } from 'react';
import { channels, topics } from '../domain/notifications.ts';
import type { Channel, Topic, Preferences } from '../domain/notifications.ts';

type Props = {
  preferences: Preferences;
  onChange: (topic: Topic, channel: Channel, enabled: boolean) => void;
};

// Native checkboxes provide keyboard and screen-reader support without custom
// switch logic. Each topic/channel combination has a distinct accessible name.
export const PreferencesPanel = memo(function PreferencesPanel({ preferences, onChange }: Props) {
  return (
    <section className="panel" aria-labelledby="preferences-heading">
      <h2 id="preferences-heading">Subscription preferences</h2>
      <p className="hint">Choose how each topic reaches you. Changes apply to future events.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th scope="col">Topic</th>{channels.map(channel => <th scope="col" key={channel}>{channel}</th>)}</tr></thead>
          <tbody>{topics.map(topic => <tr key={topic}><th scope="row">{topic}</th>
            {channels.map(channel => <td key={channel}>
              <input type="checkbox" checked={preferences[topic][channel]} aria-label={topic + ', ' + channel}
                onChange={event => onChange(topic, channel, event.target.checked)} />
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </section>
  );
});
