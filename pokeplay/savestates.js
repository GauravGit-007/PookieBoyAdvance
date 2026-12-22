/**
 * Where save states are kept.
 *
 * They live in IndexedDB rather than localStorage: a state is around 700 KB and
 * localStorage only holds about 5 MB for the whole site, which it also shares
 * with the games' own battery saves.
 *
 * Every state belongs to one exact ROM. The four letter code in the header isn't
 * enough to tell games apart, because ROM hacks keep the code of the original.
 */
const SaveStates = (() => {
  const DB_NAME = 'pokeplay';
  const INFO = 'stateInfo';   // Slot, time and thumbnail, for listing slots
  const DATA = 'stateData';   // The snapshot itself
  let opening = null;

  function open() {
    if (!opening) {
      opening = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore(INFO, { keyPath: ['rom', 'slot'] });
          request.result.createObjectStore(DATA);
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onclose = () => { opening = null; };
          db.onversionchange = () => { db.close(); opening = null; };
          resolve(db);
        };
        request.onerror = () => reject(request.error);
      });
      opening.catch(() => { opening = null; });
    }
    return opening;
  }

  // Runs one transaction and resolves once it is safely on disk
  async function transact(mode, work) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([INFO, DATA], mode);
      const request = work(tx.objectStore(INFO), tx.objectStore(DATA));
      tx.oncomplete = () => resolve(request && request.result);
      tx.onabort = () => reject(tx.error || new Error('Storage failed'));
    });
  }

  return {
    /** Fingerprint of a ROM's contents. */
    romId(buffer) {
      const words = new Uint32Array(buffer, 0, buffer.byteLength >> 2);
      let hash = 0x811C9DC5;
      for (let i = 0; i < words.length; i++) {
        // Bytes 0xC4-0xCB are where the cartridge clock shows up while playing
        if (i === 0x31 || i === 0x32) continue;
        hash = Math.imul(hash ^ words[i], 0x01000193);
      }
      return buffer.byteLength.toString(16) + '-' + (hash >>> 0).toString(16);
    },

    /** @param info {rom, slot, time, thumb} */
    save(info, state) {
      return transact('readwrite', (infos, data) => {
        data.put(state, [info.rom, info.slot]);
        infos.put(info);
      });
    },

    load(rom, slot) {
      return transact('readonly', (infos, data) => data.get([rom, slot]));
    },

    remove(rom, slot) {
      return transact('readwrite', (infos, data) => {
        data.delete([rom, slot]);
        infos.delete([rom, slot]);
      });
    },

    /** Info for every used slot of a ROM, keyed by slot. */
    async list(rom) {
      const range = IDBKeyRange.bound([rom], [rom, []]);
      const infos = await transact('readonly', (store) => store.getAll(range));
      return Object.fromEntries(infos.map((info) => [info.slot, info]));
    }
  };
})();
