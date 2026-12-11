import { SERVER_API_URL } from '../config/serverUrl';
import axiosApi from '../../features/auth/interceptor';

const BASE = `${SERVER_API_URL}/api/entries`;

const fail = (error, fallback) => {
  const e = new Error(error.response?.data?.message || error.message || fallback);
  e.status = error.response?.status;
  e.data = error.response?.data?.data;
  return e;
};

async function call(promise, fallback) {
  try {
    return (await promise).data;
  } catch (error) {
    throw fail(error, fallback);
  }
}

export const fetchEntriesEndpoint = ({ q = '', page = 1, limit = 50 } = {}) =>
  call(axiosApi.get(BASE, { params: { q, page, limit } }), 'Failed to fetch entries');

export const fetchEntryEndpoint = (id) => call(axiosApi.get(`${BASE}/${id}`), 'Failed to fetch entry');

export const addEntryEndpoint = (entry) => call(axiosApi.post(BASE, entry), 'Failed to add entry');

export const updateEntryEndpoint = (id, changes) => call(axiosApi.put(`${BASE}/${id}`, changes), 'Failed to update entry');

export const addSenseEndpoint = (id, sense) => call(axiosApi.post(`${BASE}/${id}/senses`, sense), 'Failed to add sense');

export const updateSenseEndpoint = (id, senseId, sense) =>
  call(axiosApi.put(`${BASE}/${id}/senses/${senseId}`, sense), 'Failed to update sense');

export const deleteSenseEndpoint = (id, senseId) => call(axiosApi.delete(`${BASE}/${id}/senses/${senseId}`), 'Failed to delete sense');

export const fetchEntryStatisticsEndpoint = () => call(axiosApi.get(`${BASE}/statistics`), 'Failed to fetch statistics');
