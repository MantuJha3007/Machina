// Drives the interface's own API client against a running server and worker.
//   LWD_URL=http://127.0.0.1:8000 node test/integration.mjs
import assert from 'node:assert/strict'

globalThis.LWD_API_BASE = process.env.LWD_URL || 'http://127.0.0.1:8000'

// Node's global fetch does not persist cookies automatically; keep a minimal cookie jar.
const realFetch = globalThis.fetch
const jar = new Map()
globalThis.fetch = async (url, init = {}) => {
  const headers = new Headers(init.headers || {})
  if (jar.size > 0) {
    headers.set('cookie', [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; '))
  }
  const res = await realFetch(url, { ...init, headers })
  const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
  for (const raw of setCookies) {
    const [pair] = raw.split(';', 1)
    const idx = pair.indexOf('=')
    if (idx > 0) {
      const k = pair.slice(0, idx).trim()
      const v = pair.slice(idx + 1).trim()
      if (v) jar.set(k, v)
      else jar.delete(k)
    }
  }
  return res
}

const { api } = await import('../src/lib/api.ts')

const health = await api.health()
assert.equal(health.ok, true)
assert.ok((await api.materials()).al6061t6)

const page = await (await fetch(globalThis.LWD_API_BASE + '/')).text()
assert.match(page, /<div id="root">/, 'built interface is served')

await assert.rejects(api.me(), /authentication|session/i)
if (process.env.LWD_TEST_EMAIL && process.env.LWD_TEST_PASSWORD) {
  const logged = await api.login(process.env.LWD_TEST_EMAIL, process.env.LWD_TEST_PASSWORD)
  assert.equal(logged.ok, true)
  assert.equal((await api.me()).user.email, process.env.LWD_TEST_EMAIL)
} else {
  throw new Error('Set LWD_TEST_EMAIL and LWD_TEST_PASSWORD to run authenticated integration checks')
}

const project = await api.createProject('integration')
await assert.rejects(api.upload(project.id, new Blob(['junk'])), /Not a STEP file/)
const geo = await api.benchmark(project.id, 'bracket')
assert.equal(geo.profile.edges.length, 10)
await assert.rejects(
  api.saveSetup(project.id, geo.id, { ...geo.default_setup, supports: [] }), /support/i)
const setup = await api.saveSetup(project.id, geo.id, geo.default_setup)
const { id } = await api.startRun(project.id, setup.id, 'baseline')

let run
for (let i = 0; i < 600; i++) {
  run = await api.run(id)
  if (!['queued', 'running'].includes(run.status)) break
  await new Promise((r) => setTimeout(r, 500))
}
assert.equal(run.status, 'done', run.error || '')
const fields = await api.fields(id, 'baseline')
assert.equal(fields.density.length, (await api.grid(id)).centres.length)
assert.ok((await api.mesh(id, 'original')).indices.length > 0)
assert.equal((await api.runSetup(id)).geometry.id, geo.id)
assert.ok((await api.runs()).some((r) => r.id === id))
console.log('integration ok')
