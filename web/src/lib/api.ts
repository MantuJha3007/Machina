import type {
  AuthResponse,
  AuthUser,
  FieldData,
  Geometry,
  HealthResponse,
  MaterialsMap,
  MeshData,
  Run,
  RunSummary,
  Settings,
} from '../types/lwd'

const getBase = () => {
  const g = globalThis as typeof globalThis & { LWD_API_BASE?: string }
  return (g.LWD_API_BASE || '') + '/api'
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(getBase() + path, { credentials: 'include', ...options })
  } catch {
    throw new Error('Cannot reach the server. Is run_app.py running?')
  }
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = Array.isArray(body.detail)
        ? body.detail
            .map((d: { loc?: string[]; msg?: string }) => `${d.loc?.slice(-1)[0]}: ${d.msg}`)
            .join('; ')
        : body.detail || detail
    } catch {
      /* not JSON */
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const api = {
  health: () => request<HealthResponse>('/health'),
  materials: () => request<MaterialsMap>('/materials'),
  me: () => request<{ user: AuthUser }>('/auth/me'),
  register: (name: string, email: string, password: string) =>
    request<AuthResponse>('/auth/register', json('POST', { name, email, password })),
  verifyEmail: (email: string, code: string) =>
    request<AuthResponse>('/auth/verify-email', json('POST', { email, code })),
  resendCode: (email: string, kind: 'verify' | 'reset') =>
    request<AuthResponse>('/auth/resend-code', json('POST', { email, kind })),
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', json('POST', { email, password })),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  forgotPassword: (email: string) =>
    request<AuthResponse>('/auth/forgot-password', json('POST', { email })),
  resetPassword: (email: string, code: string, new_password: string) =>
    request<AuthResponse>('/auth/reset-password', json('POST', { email, code, new_password })),
  runs: () => request<RunSummary[]>('/runs'),
  createProject: (name: string) => request<{ id: number }>('/projects', json('POST', { name })),
  benchmark: (pid: number, name: string) =>
    request<Geometry>(`/projects/${pid}/benchmark/${name}`, { method: 'POST' }),
  upload: (pid: number, file: File | Blob) => {
    const form = new FormData()
    form.append('file', file)
    return request<Geometry>(`/projects/${pid}/geometry`, { method: 'POST', body: form })
  },
  saveSetup: (pid: number, geometryId: number, settings: Settings) =>
    request<{ id: number; elements: number; keep_solid_fraction: number }>(
      `/projects/${pid}/setup`,
      json('PUT', { geometry_id: geometryId, settings }),
    ),
  startRun: (pid: number, setupId: number, mode: string) =>
    request<{ id: number }>(`/projects/${pid}/runs`, json('POST', { setup_id: setupId, mode })),
  run: (id: number) => request<Run>(`/runs/${id}`),
  runSetup: (id: number) =>
    request<{ settings: Settings; geometry: Geometry & { project_id: number } }>(
      `/runs/${id}/setup`,
    ),
  cancel: (id: number) => request<{ ok: boolean }>(`/runs/${id}/cancel`, { method: 'POST' }),
  grid: (id: number) =>
    request<{ centres: [number, number][]; h: number }>(`/runs/${id}/grid`),
  fields: (id: number, state: 'live' | 'baseline' | 'optimized') =>
    request<FieldData>(`/runs/${id}/fields/${state}`),
  mesh: (id: number, which: 'original' | 'optimized') =>
    request<MeshData>(`/runs/${id}/mesh/${which}`),
}
