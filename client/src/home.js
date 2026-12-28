import './styles/base.css';
import './styles/home.css';
import { createRuler } from './shared/ruler.js';

const items = [
  { label: 'Introduction', score: 6, note: 'Most students moved on quickly.' },
  { label: 'First example', score: 14, note: 'A few students came back to read it again.' },
  { label: 'Practice question', score: 22, note: 'Some first answers were wrong.' },
  { label: 'The rule explained', score: 78, note: 'Students slowed down, returned to it, or stopped here.' },
  { label: 'Second question', score: 55, note: 'Many first answers were wrong, straight after the hard part.' },
  { label: 'Try it yourself', score: 27, note: 'Most students solved it.' },
  { label: 'Summary', score: 5, note: 'Nearly everyone finished.' },
];
const reading = document.querySelector('#home-reading');
const describe = (index) => { reading.textContent = `${items[index].label}: ${items[index].note}`; };
const ruler = createRuler({ items, selected: 3, onSelect: describe });
document.querySelector('#home-ruler').append(ruler.element);
describe(3);

document.querySelector('#join-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const code = new FormData(event.target).get('code').trim().toUpperCase();
  location.href = `/learn.html?code=${encodeURIComponent(code)}`;
});
