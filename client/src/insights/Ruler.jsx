import { useEffect, useRef } from 'react';
import { createRuler } from '../shared/ruler.js';

// The ruler is plain JavaScript because the home page uses it too.
// React creates it once per set of items, then tells it which mark to show.
export default function Ruler({ items, selected, onSelect }) {
  const holder = useRef(null);
  const ruler = useRef(null);
  const latest = useRef(onSelect);
  const start = useRef(selected);

  useEffect(() => { latest.current = onSelect; start.current = selected; });
  useEffect(() => {
    ruler.current = createRuler({ items, selected: start.current, onSelect: (index) => latest.current(index) });
    holder.current.replaceChildren(ruler.current.element);
  }, [items]);
  useEffect(() => { ruler.current.show(selected); }, [selected, items]);
  return <div ref={holder} />;
}
