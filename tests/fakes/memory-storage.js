/* In-memory storage adapter for tests. Same interface as the production adapter:
   read(key) -> value or null; write(key, value). Values are JSON-serialisable. */
window.GymLog = window.GymLog || {};
GymLog.createMemoryStorage = function () {
  const data = new Map();
  return {
    read: (key) => (data.has(key) ? JSON.parse(data.get(key)) : null),
    write: (key, value) => { data.set(key, JSON.stringify(value)); },
  };
};
