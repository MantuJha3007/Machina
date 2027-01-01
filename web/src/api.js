const BASE = (globalThis.LWD_API_BASE || '') + '/api'

async function request(path, options) {
  let res
  try {
    res = await fetch(BASE + path, options)
  } catch {
    throw new Error('Cannot reach the server. Is run_app.py running?')
  }
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = Array.isArray(body.detail)
        ? body.detail.map((d) => `${d.loc?.slice(-1)[0]}: ${d.msg}`).join('; ')
        : body.detail || detail
    } catch { /* not JSON */ }
    throw new Error(detail)
  }
  return res.json()
}

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const api = {
  health: () => request('/health'),
  materials: () => request('/materials'),
  runs: () => request('/runs'),
  createProject: (name) => request('/projects', json('POST', { name })),
  benchmark: (pid, name) => request(`/projects/${pid}/benchmark/${name}`, { method: 'POST' }),
  upload: (pid, file) => {
    const form = new FormData()
    form.append('file', file)
    return request(`/projects/${pid}/geometry`, { method: 'POST', body: form })
  },
  saveSetup: (pid, geometryId, settings) =>
    request(`/projects/${pid}/setup`, json('PUT', { geometry_id: geometryId, settings })),
  startRun: (pid, setupId, mode) =>
    request(`/projects/${pid}/runs`, json('POST', { setup_id: setupId, mode })),
  run: (id) => request(`/runs/${id}`),
  runSetup: (id) => request(`/runs/${id}/setup`),
  cancel: (id) => request(`/runs/${id}/cancel`, { method: 'POST' }),
  grid: (id) => request(`/runs/${id}/grid`),
  fields: (id, state) => request(`/runs/${id}/fields/${state}`),
  mesh: (id, which) => request(`/runs/${id}/mesh/${which}`),
}
