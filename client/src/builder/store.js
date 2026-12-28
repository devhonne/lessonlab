// All builder changes go through applyCommand. It never edits the old lesson,
// so undo only has to keep the previous copies.
export function applyCommand(lesson, command) {
  const { blocks } = lesson;
  switch (command.type) {
    case 'details':
      return { ...lesson, ...command.changes };
    case 'add':
      return { ...lesson, blocks: blocks.toSpliced(command.index, 0, command.block) };
    case 'update':
      return { ...lesson, blocks: blocks.map((block) => (block.id === command.id ? { ...block, ...command.changes } : block)) };
    case 'remove':
      return { ...lesson, blocks: blocks.filter((block) => block.id !== command.id) };
    case 'move': {
      const from = blocks.findIndex((block) => block.id === command.id);
      const to = Math.max(0, Math.min(blocks.length - 1, command.to));
      if (from === -1 || from === to) return lesson;
      return { ...lesson, blocks: blocks.toSpliced(from, 1).toSpliced(to, 0, blocks[from]) };
    }
    default:
      throw new Error(`Unknown command: ${command.type}`);
  }
}

const LIMIT = 100;
const TYPING_GAP = 1000;

export function createStore(lesson, { now = Date.now } = {}) {
  let past = [];
  let present = lesson;
  let future = [];
  let lastKey = null;
  let lastTime = 0;
  const listeners = new Set();
  const tell = (change) => listeners.forEach((listener) => listener(present, change));

  return {
    get lesson() { return present; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    subscribe(listener) { listeners.add(listener); },

    // Commands with the same key close together, such as typing in one box,
    // become a single undo step.
    run(command, key = null) {
      const next = applyCommand(present, command);
      if (next === present) return;
      const sameTyping = key !== null && key === lastKey && now() - lastTime < TYPING_GAP;
      if (!sameTyping) past = [...past, present].slice(-LIMIT);
      present = next;
      future = [];
      lastKey = key;
      lastTime = now();
      tell({ source: key ? 'typing' : 'command' });
    },
    undo() {
      if (!past.length) return;
      future = [present, ...future];
      present = past.at(-1);
      past = past.slice(0, -1);
      lastKey = null;
      tell({ source: 'history' });
    },
    redo() {
      if (!future.length) return;
      past = [...past, present];
      [present, ...future] = future;
      lastKey = null;
      tell({ source: 'history' });
    },
  };
}
