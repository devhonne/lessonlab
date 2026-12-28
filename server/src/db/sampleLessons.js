import { randomUUID } from 'node:crypto';
import { createBlock } from '../../../shared/blocks.js';

const block = (type, values) => ({ ...createBlock(type), ...values });
const list = (texts) => texts.map((text) => ({ id: randomUUID(), text }));
const choice = (question, texts, correctIndex, explanation) => {
  const options = list(texts);
  return block('choice', { question, options, correct: options[correctIndex].id, explanation });
};

export function closuresLesson() {
  return {
    title: 'How JavaScript closures remember',
    subject: 'Code',
    blocks: [
      block('text', { heading: 'Functions can remember', body: 'A function in JavaScript can use variables from the place where it was created. It keeps that access even after the outer function has finished.\n\nThis is called a closure.' }),
      block('text', { heading: 'A small counter', body: 'function makeCounter() {\n  let count = 0;\n  return () => {\n    count += 1;\n    return count;\n  };\n}\n\nEach call to makeCounter creates a new count. The returned function keeps using that same count.' }),
      choice('You run const next = makeCounter(). What does the second call to next() return?', ['0', '1', '2', 'undefined'], 2, 'The count starts at 0. The first call makes it 1 and the second makes it 2.'),
      block('text', { heading: 'Lexical environments', body: 'Closures retain a reference to the lexical environment of their enclosing scope, so bindings persist for the lifetime of the function object.' }),
      choice('You make two counters and call the first one three times. What does the first call to the second counter return?', ['1', '3', '4'], 0, 'Every call to makeCounter creates its own count, so the second counter still starts from 0.'),
      block('blank', { sentence: 'A function together with the variables it remembers is called a ___.', answers: ['closure', 'closures'], explanation: 'The function closes over the variables around it.' }),
      block('code', { question: 'Write makeAdder(n). It should return a function that adds n to the number you give it.', starter: 'function makeAdder(n) {\n  // return a function here\n}', tests: [{ call: 'makeAdder(2)(3)', expected: '5' }, { call: 'makeAdder(-1)(10)', expected: '9' }], explanation: 'One answer is: return (x) => x + n; The inner function remembers n.' }),
    ],
  };
}

// The second version explains the hard block in plain words.
export function improvedClosures(lesson) {
  const blocks = structuredClone(lesson.blocks);
  blocks[3].heading = 'Each call gets its own box';
  blocks[3].body = 'Think of every call to makeCounter as opening a new box with its own count inside.\n\nconst a = makeCounter();\nconst b = makeCounter();\n\na and b use different boxes. Calling a() never changes the count that b uses.';
  return { ...lesson, blocks };
}

export function chartLesson() {
  return {
    title: 'Reading a bar chart carefully',
    subject: 'Data',
    blocks: [
      block('text', { heading: 'Look at the axis first', body: 'A bar chart compares amounts using the length of each bar. Before you compare the bars, check the numbers on the axis. Does it start at zero?' }),
      choice('One bar shows 50 and another shows 52, but the axis starts at 49. How will the second bar look?', ['Three times as tall', 'Slightly taller', 'The same height'], 0, 'Above 49, the first bar is 1 unit tall and the second is 3 units. The real difference is only 4 percent.'),
      block('order', { question: 'Put these steps in a sensible order.', items: list(['Read the title', 'Check what the axis measures', 'Compare the bars', 'Say what the chart shows']), explanation: 'Knowing the topic and the scale first stops you from misreading the bars.' }),
      block('blank', { sentence: 'To compare bar lengths fairly, the axis should start at ___.', answers: ['0', 'zero'], explanation: 'Bar length stands for the amount, so cutting off the bottom changes the comparison.' }),
    ],
  };
}

export function contrastLesson() {
  return {
    title: 'Colour contrast for beginners',
    subject: 'Design',
    blocks: [
      block('text', { heading: 'Can everyone read it?', body: 'Contrast is the difference in brightness between text and its background. Pale grey text on white may look neat, but many people will struggle to read it, especially outdoors.' }),
      choice('What contrast ratio does WCAG level AA ask for with normal-size text?', ['2 to 1', '3 to 1', '4.5 to 1', '21 to 1'], 2, 'Normal text needs at least 4.5 to 1. Large text needs at least 3 to 1.'),
      block('blank', { sentence: 'Black text on a white background has a contrast ratio of ___ to 1.', answers: ['21', 'twenty one', 'twenty-one'], explanation: '21 to 1 is the highest ratio possible.' }),
      choice('A form shows errors only by turning the border red. What should you add?', ['A brighter red', 'A text message', 'A thicker border'], 1, 'Some people cannot tell the colours apart. A message also explains how to fix the problem.'),
    ],
  };
}
