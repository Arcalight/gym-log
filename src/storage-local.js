/* Production storage adapter over localStorage. Same interface as tests/fakes/memory-storage.js. */
window.GymLog = window.GymLog || {};
GymLog.createLocalStorage = function (prefix) {
  prefix = prefix || 'gymlog:';
  return {
    read(key) {
      const raw = localStorage.getItem(prefix + key);
      return raw === null ? null : JSON.parse(raw);
    },
    write(key, value) { localStorage.setItem(prefix + key, JSON.stringify(value)); },
    // Ask Safari not to evict our data; harmless if unsupported.
    requestPersistence() {
      return navigator.storage && navigator.storage.persist ? navigator.storage.persist() : Promise.resolve(false);
    },
  };
};
