// A thin promise wrapper around IndexedDB.
// lessons: progress by join code, attempts: tokens, outbox: events not sent yet.
const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function open() {
  const request = indexedDB.open('lessonlab', 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    db.createObjectStore('lessons', { keyPath: 'code' });
    db.createObjectStore('attempts', { keyPath: 'id' });
    db.createObjectStore('outbox', { keyPath: 'id' }).createIndex('attempt', ['attemptId', 'sequence']);
  };
  return done(request);
}

export async function openStorage() {
  const db = await open();
  const write = (names, work) => new Promise((resolve, reject) => {
    const tx = db.transaction(names, 'readwrite');
    work(...names.map((name) => tx.objectStore(name)));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  const read = (name) => db.transaction(name).objectStore(name);

  return {
    loadLesson: (code) => done(read('lessons').get(code)),
    saveLesson: (record) => write(['lessons'], (lessons) => lessons.put(record)),
    saveAttempt: (attempt) => write(['attempts'], (attempts) => attempts.put(attempt)),
    loadAttempt: (id) => done(read('attempts').get(id)),
    // Progress and its event are saved together, so one cannot exist alone.
    saveWithEvent: (record, event) => write(['lessons', 'outbox'], (lessons, outbox) => { lessons.put(record); outbox.put(event); }),
    async nextEvents(limit) {
      const index = read('outbox').index('attempt');
      const [first] = await done(index.getAll(null, 1));
      if (!first) return [];
      const { attemptId } = first;
      return done(read('outbox').index('attempt').getAll(IDBKeyRange.bound([attemptId, 0], [attemptId, Infinity]), limit));
    },
    removeEvents: (ids) => write(['outbox'], (outbox) => ids.forEach((id) => outbox.delete(id))),
  };
}
