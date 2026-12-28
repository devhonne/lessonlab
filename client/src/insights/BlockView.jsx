import { BLOCK_NAMES, blockTitle } from '../../../shared/blocks.js';

export default function BlockView({ block }) {
  return (
    <article className="shown-block">
      <p className="kind">{BLOCK_NAMES[block.type]}</p>
      <h2>{blockTitle(block)}</h2>
      {block.body && <p className="block-text">{block.body}</p>}
      {block.image?.url && <img src={block.image.url} alt={block.image.alt} />}
      {block.transcript && <p className="block-text">{block.transcript}</p>}
      {block.options && <ul className="answers">{block.options.map((option) => <li key={option.id}>{option.text}{option.id === block.correct && <strong> (correct)</strong>}</li>)}</ul>}
      {block.items && <ol className="answers numbered">{block.items.map((item) => <li key={item.id}>{item.text}</li>)}</ol>}
      {block.type === 'blank' && <p>Accepted: {block.answers.filter(Boolean).join(', ')}</p>}
      {block.starter && <pre>{block.starter}</pre>}
    </article>
  );
}
