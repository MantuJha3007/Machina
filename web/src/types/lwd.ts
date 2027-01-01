export interface HealthResponse {
  ok: boolean
  calculix: boolean
  ai_model: boolean
  mail_mode?: 'console' | 'gmail' | string
  google_oauth?: boolean
}

export interface AuthUser {
  id: number
  email: string
  name: string
  is_verified: boolean
}

export interface AuthResponse {
  ok: boolean
  user?: AuthUser
  email?: string
  mail_mode?: string
  message?: string
}

export interface Material {
  name: string
  E: number
  nu: number
  density: number
  yield: number
  source: string
}

export type MaterialsMap = Record<string, Material>

export interface ProfileEdge {
  id: number
  kind: 'line' | 'circle' | 'arc' | 'curve' | string
  loop: number
  points: [number, number][]
  center: [number, number] | null
  radius: number | null
  length: number
}

export interface PartProfile {
  loops: [number, number][][]
  edges: ProfileEdge[]
  thickness: number
  bounds: [[number, number], [number, number]]
  area: number
}

export interface LoadItem {
  edges: number[]
  force: [number | string, number | string]
}

export interface CircleRegion {
  type: 'circle'
  u: number | string
  v: number | string
  r: number | string
}

export interface RectRegion {
  type: 'rect'
  u0: number | string
  v0: number | string
  u1: number | string
  v1: number | string
}

export type Region = CircleRegion | RectRegion

export interface Settings {
  material: string
  supports: number[]
  loads: LoadItem[]
  volume_fraction: number | string
  max_displacement_mm: number | string
  safety_factor: number | string
  min_wall_mm: number | string
  tool_diameter_mm: number | string
  min_radius_mm: number | string
  element_size_mm: number | string
  keep_solid: Region[]
  keep_void: Region[]
}

export interface Geometry {
  id: number
  name: string
  project_id?: number
  sha256?: string
  profile: PartProfile
  default_setup?: Partial<Settings> | null
}

export interface RunSummary {
  id: number
  mode: string
  status: string
  created: number
  geometry: string
  mass_saving?: number | null
  verdict?: string | null
  failed_count?: number | null
}

export interface HistoryPoint {
  iteration: number
  compliance: number
  volume?: number
  change?: number
  p?: number
  beta?: number
}

export interface VerifiedBlock {
  nodes: number
  elements: number
  maxh: number
  compliance: number
  max_displacement: number
  max_von_mises: number
  max_von_mises_peak: number
  safety_factor: number
  safety_factor_peak: number
  stress_exclusion_mm: number
  reaction_error: number
  volume: number
  mass_kg: number
}

export interface CheckItem {
  name: string
  status: 'pass' | 'fail' | 'warning' | 'not checked' | string
  measured: number | string
  limit: number | string
}

export interface SearchTrial {
  volume_fraction: number
  passed: boolean
  mass_g?: number
  reason?: string
}

export interface RunResult {
  mode: string
  setup: Settings
  material: Material
  grid: { elements: number; h: number }
  original: {
    predicted_2d: {
      compliance: number
      residual: number
      max_displacement: number
      reaction: [number, number]
    }
    verified: VerifiedBlock
  }
  optimization?: {
    compliance: number
    iterations: number
    converged: boolean
    volume_fraction: number
    seconds: number
    history: HistoryPoint[]
    filter_radius_mm: number
    gray_fraction: number
  }
  rebuild?: {
    pieces: number
    valid: boolean
    volume: number
    faces: number
    connected: boolean
    small_holes_filled: number
  }
  optimized?: {
    verified: VerifiedBlock
    coarse: VerifiedBlock
  }
  thinned_plate?: {
    verified: VerifiedBlock
    thickness_mm: number
  }
  mass_saving?: number
  limits?: CheckItem[]
  checks?: CheckItem[]
  status?: {
    label: string
    failed: string[]
  }
  search?: {
    trials: SearchTrial[]
    found_passing_design: boolean
  }
  warm_start?: {
    used: boolean
  }
  seconds: number
}

export interface RunProgress {
  iteration?: number
  compliance?: number
  volume?: number
  change?: number
  p?: number
  beta?: number
  trial?: number
  of?: number
  volume_fraction?: number
}

export interface Run {
  id: number
  setup_id?: number
  mode: string
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled' | string
  stage: string
  error?: string | null
  created?: number
  finished?: number | null
  progress?: RunProgress | null
  result?: RunResult
}

export interface FieldData {
  centres: [number, number][]
  h: number
  density: number[]
  displacement?: number[]
  von_mises?: number[]
  strain?: number[]
  energy?: number[]
}

export type FieldKey = 'density' | 'energy' | 'von_mises' | 'displacement' | 'strain'

export interface MeshData {
  positions: number[]
  indices: number[]
  displacement: number[]
}

export interface MeshesState {
  original?: MeshData
  optimized?: MeshData
  max?: number
}

export type ViewMode = 'setup' | 'mesh' | 'field' | 'verified' | 'compare'
export type CameraPreset = 'iso' | 'top' | 'front' | 'fit'
