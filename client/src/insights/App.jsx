import { useMemo, useState } from 'react';
import { blockTitle } from '../../../shared/blocks.js';
import BlockView from './BlockView.jsx';
import Compare from './Compare.jsx';
import Ruler from './Ruler.jsx';
import { useApi } from './useApi.js';

const highest = (blocks) => blocks.reduce((best, row, index) => ((row.score ?? -1) > (blocks[best].score ?? -1) ? index : best), 0);

export default function App({ id }) {
  const [version, setVersion] = useState(null);
  const { data, error, loading } = useApi(`/lessons/${id}/insights${version ? `?version=${version}` : ''}`);
  return (
    <>
      <header className="site-head">
        <a className="brand" href="/library.html">LessonLab</a>
        <a className="button quiet" href={`/builder.html?id=${id}`}>Edit lesson</a>
      </header>
      <main className="insights" data-subject={data?.subject}>
        {error && <><h1>The map did not load</h1><p className="error">{error.message}</p></>}
        {!data && !error && <p className="loading">Loading the confusion map</p>}
        {data && <Results key={data.version} id={id} data={data} loading={loading} onVersion={setVersion} />}
      </main>
    </>
  );
}

function Results({ id, data, loading, onVersion }) {
  const { blocks, versions, version, started, finished, sample, title } = data;
  const [selected, setSelected] = useState(() => (blocks.length ? highest(blocks) : 0));
  const items = useMemo(() => blocks.map((row) => ({ label: blockTitle(row.block), score: row.score })), [blocks]);

  if (version === null) return <><h1>{title}</h1><p className="lead">Publish this lesson and share it. The confusion map appears once students have taken it.</p></>;
  const row = blocks[selected];
  return (
    <>
      <div className="insights-head">
        <div>
          <h1>{title}</h1>
          <p className="lead">{started} started, {finished} finished {sample && <span className="tag">Includes sample data</span>}</p>
        </div>
        <label>Showing <select value={version} disabled={loading} onChange={(event) => onVersion(Number(event.target.value))}>
          {versions.map(({ number }) => <option key={number} value={number}>Version {number}</option>)}
        </select></label>
      </div>

      <section className="map" aria-label="Confusion map">
        <div className="map-detail">
          <BlockView block={row.block} />
          <div className="why" aria-live="polite">
            <p className="kind">Block {selected + 1} of {blocks.length}</p>
            {row.score === null ? <p className="score-text">Not enough data yet</p> : <p className="score-text"><strong>{row.score}</strong> out of 100 for possible confusion</p>}
            {row.score === null && <p>{row.reached} of the 5 students needed have reached this block.</p>}
            {row.score !== null && row.reasons.length === 0 && <p>No signs of confusion here.</p>}
            <ul>{row.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
          </div>
        </div>
        <Ruler items={items} selected={selected} onSelect={setSelected} />
        <p className="hint">Drag along the ruler or use the arrow keys. A slow student may have been taking a break, so treat this as a clue.</p>
      </section>

      {versions.length > 1 && <Compare id={id} versions={versions} />}

      <section className="panel">
        <h2>All blocks</h2>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Results for all blocks">
          <table>
            <thead><tr><th>Block</th><th>Score</th><th>Reached</th><th>Wrong first</th><th>Slow</th><th>Came back</th><th>Stopped</th></tr></thead>
            <tbody>{blocks.map(({ block, score, reached, counts }, index) => (
              <tr key={block.id}><th scope="row"><button className="link" onClick={() => { setSelected(index); scrollTo({ top: 0, behavior: 'smooth' }); }}>{blockTitle(block)}</button></th>
                <td>{score ?? 'Not enough data'}</td><td>{reached}</td><td>{counts.wrong}</td><td>{counts.slow}</td><td>{counts.revisit}</td><td>{counts.exit}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </>
  );
}
