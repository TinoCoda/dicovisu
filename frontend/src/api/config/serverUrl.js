// Base URL of the API server. Empty = same origin (the Vite dev proxy or the nginx front).
// Set VITE_API_BASE at build time to point elsewhere (e.g. "https://example.org/dico").
// `import.meta.env?.` keeps this module importable from node:test.
export const SERVER_API_URL = (import.meta.env?.VITE_API_BASE ?? '').replace(/\/+$/, '');
