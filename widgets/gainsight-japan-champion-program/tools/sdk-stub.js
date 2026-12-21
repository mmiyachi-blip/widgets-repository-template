// Test stub for '@gainsight-hub/sdk' (harness only). ?user=1 -> logged in, ?fail=1 -> connector rejects.
const q = new URLSearchParams(location.search)
export const web = { Context: { async User() { return q.get('user') ? { userId: 101, username: 'tester' } : { userId: null, username: 'guest' } } } }
export const connectors = { composite: { async execute(o) { window.__lastCall = o; await new Promise(r => setTimeout(r, 500)); if (q.get('fail')) throw new Error('boom'); return { ok: true } } } }
