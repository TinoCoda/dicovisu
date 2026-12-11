import { create } from 'zustand';
import {
  fetchEntriesEndpoint, fetchEntryEndpoint, addEntryEndpoint, updateEntryEndpoint,
  addSenseEndpoint, updateSenseEndpoint, deleteSenseEndpoint, fetchEntryStatisticsEndpoint,
} from '../api/entries/entryApi';

// Every action resolves to { success, message, ... } (same convention as store/words.js), never throws.
const wrap = async (fn, fallback) => {
  try {
    return await fn();
  } catch (error) {
    return { success: false, message: error.message || fallback, status: error.status, existing: error.data };
  }
};

const replaceIn = (list, entry) => list.map((e) => (e._id === entry._id ? entry : e));

export const useEntryStore = create((set) => ({
  entries: [],
  total: 0,
  page: 1,
  pages: 0,
  query: '',
  loading: false,
  selectedEntry: null,

  // Load a page of entries. append=true adds the page to the list ("Plus de résultats").
  fetchEntries: async ({ q = '', page = 1, limit = 50, append = false } = {}) => {
    set({ loading: true });
    const r = await wrap(async () => {
      const data = await fetchEntriesEndpoint({ q, page, limit });
      set((s) => ({
        entries: append ? [...s.entries, ...data.data] : data.data,
        total: data.total, page: data.page, pages: data.pages, query: q,
      }));
      return { success: true, total: data.total, data: data.data };
    }, 'Failed to fetch entries');
    set({ loading: false });
    return r;
  },

  fetchEntry: (id) => wrap(async () => {
    const data = await fetchEntryEndpoint(id);
    set((s) => ({ selectedEntry: data.data, entries: replaceIn(s.entries, data.data) }));
    return { success: true, data: data.data };
  }, 'Failed to fetch entry'),

  setSelectedEntry: (selectedEntry) => set({ selectedEntry }),

  // payload: { headword, variants?, senses: [...] }. On 409 -> { success:false, conflict:true, existing:[entries] }.
  addEntry: (payload, { newHomograph = false } = {}) => wrap(async () => {
    try {
      const data = await addEntryEndpoint(newHomograph ? { ...payload, newHomograph: true } : payload);
      set((s) => ({ entries: [...s.entries, data.data] }));
      return { success: true, message: 'Entrée ajoutée', data: data.data };
    } catch (error) {
      if (error.status === 409) return { success: false, conflict: true, existing: error.data || [], message: 'Cette entrée existe déjà', status: 409 };
      throw error;
    }
  }, 'Failed to add entry'),

  updateEntry: (id, changes) => wrap(async () => {
    const data = await updateEntryEndpoint(id, changes);
    set((s) => ({ entries: replaceIn(s.entries, data.data), selectedEntry: s.selectedEntry?._id === id ? data.data : s.selectedEntry }));
    return { success: true, message: 'Entrée modifiée', data: data.data };
  }, 'Failed to update entry'),

  addSense: (id, sense) => wrap(async () => {
    const data = await addSenseEndpoint(id, sense);
    set((s) => ({ entries: replaceIn(s.entries, data.data), selectedEntry: s.selectedEntry?._id === id ? data.data : s.selectedEntry }));
    return { success: true, message: 'Sens ajouté', data: data.data };
  }, 'Failed to add sense'),

  updateSense: (id, senseId, sense) => wrap(async () => {
    const data = await updateSenseEndpoint(id, senseId, sense);
    set((s) => ({ entries: replaceIn(s.entries, data.data), selectedEntry: s.selectedEntry?._id === id ? data.data : s.selectedEntry }));
    return { success: true, message: 'Sens modifié', data: data.data };
  }, 'Failed to update sense'),

  deleteSense: (id, senseId) => wrap(async () => {
    const data = await deleteSenseEndpoint(id, senseId);
    set((s) => ({ entries: replaceIn(s.entries, data.data), selectedEntry: s.selectedEntry?._id === id ? data.data : s.selectedEntry }));
    return { success: true, message: 'Sens supprimé', data: data.data };
  }, 'Failed to delete sense'),

  fetchStatistics: () => wrap(async () => {
    const data = await fetchEntryStatisticsEndpoint();
    return { success: true, data: data.data };
  }, 'Failed to fetch statistics'),

  // Existing entries by normalised key for a list of headwords (import preview). Returns Map key -> [entries].
  findByHeadwords: async (headwords, normalize, concurrency = 5) => {
    const keys = [...new Set(headwords.map((h) => normalize(h)).filter(Boolean))];
    const map = new Map();
    let next = 0;
    const worker = async () => {
      while (next < keys.length) {
        const key = keys[next++];
        try {
          const data = await fetchEntriesEndpoint({ q: key, limit: 50 });
          const hits = data.data.filter((e) => e.key === key).sort((a, b) => (a.homograph || 1) - (b.homograph || 1));
          if (hits.length) map.set(key, hits);
        } catch (error) {
          // A failed lookup must not look like "does not exist": make the preview fail loudly instead.
          throw new Error(`Recherche de « ${key} » impossible : ${error.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, keys.length) }, worker));
    return map;
  },

}));
