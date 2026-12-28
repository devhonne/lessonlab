import { useState } from 'react';
import { blockTitle } from '../../../shared/blocks.js';
import { useApi } from './useApi.js';

const show = (score) => (score === null ? 'No score' : score);

export default function Compare({ id, versions }) {
  const [from, setFrom] = useState(versions[1].number);
  const [to, setTo] = useState(versions[0].number);
  const { data, error, loading } = useApi(`/lessons/${id}/compare?from=${from}&to=${to}`);
  const options = versions.map(({ number }) => <option key={number} value={number}>Version {number}</option>);
  return (
    <section className="panel">
      <h2>Did the change help?</h2>
      <div className="row">
        <label>From <select value={from} onChange={(event) => setFrom(Number(event.target.value))}>{options}</select></label>
        <label>to <select value={to} onChange={(event) => setTo(Number(event.target.value))}>{options}</select></label>
      </div>
      {error && <p className="error">{error.message}</p>}
      {loading && <p>Comparing versions</p>}
      {data && !loading && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Version comparison">
          <table>
            <thead><tr><th>Block</th><th>Content</th><th>Version {data.from}</th><th>Version {data.to}</th><th>Change</th></tr></thead>
            <tbody>{data.rows.map(({ block, change, before, after }) => {
              const difference = before === null || after === null ? null : after - before;
              return (
                <tr key={block.id} className={change === 'edited' ? 'edited' : ''}>
                  <th scope="row">{blockTitle(block)}</th><td>{change}</td><td>{show(before)}</td><td>{show(after)}</td>
                  <td>{difference === null ? 'Cannot compare' : difference === 0 ? 'Same' : `${Math.abs(difference)} ${difference < 0 ? 'lower' : 'higher'}`}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      <p className="hint">Different students took each version, so a lower score suggests an improvement but does not prove it.</p>
    </section>
  );
}
