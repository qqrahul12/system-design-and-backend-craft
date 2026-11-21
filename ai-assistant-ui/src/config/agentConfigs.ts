export interface PresetGoal {
  title: string
  desc: string
  prompt: string
  complexity?: 'BASIC' | 'INTERMEDIATE' | 'ADVANCED'
  icon?: string
}

export const PRESET_GOALS: PresetGoal[] = [
  {
    title: '🎬 Inception VIP Booking',
    desc: '2 Center seats for Inception tonight with promo CINE20 & check popcorn rules',
    prompt: 'Book 2 premier center seats for Inception tonight with promo CINE20 and verify popcorn rules',
    complexity: 'BASIC',
  },
  {
    title: '🍿 Interstellar Sci-Fi Odyssey',
    desc: 'Dolby format, VIP seating lock, apply VIP50 voucher & inspect refund cutoff',
    prompt: 'Reserve Dolby tickets for Interstellar with VIP50 voucher and verify theater cancellation refund window',
    complexity: 'INTERMEDIATE',
  },
  {
    title: '🛡️ Compliance & Safety Audit',
    desc: 'Check MPAA R-rating restrictions and quota limit enforcement for 4 tickets',
    prompt: 'Reserve 4 tickets for Oppenheimer tonight, check R-rated age guidelines, and verify ticket quota limits',
    complexity: 'INTERMEDIATE',
  },
  {
    title: '🍅 Critic Intelligence & Swarm Booking',
    desc: 'Query live Rotten Tomatoes & Metacritic scores for Dune 2 and reserve 2 IMAX seats',
    prompt: 'Fetch live Rotten Tomatoes critic scores and critical consensus for Dune: Part Two, verify seat availability, and lock 2 premier IMAX seats',
    complexity: 'ADVANCED',
  },
]

export interface ProtocolConfig {
  id: 'websocket' | 'sse' | 'rest'
  label: string
  description: string
  latency: string
  badgeStyle: string
}

export const SWARM_PROTOCOLS: ProtocolConfig[] = [
  {
    id: 'websocket',
    label: 'Bi-Directional WebSocket',
    description: 'Sub-millisecond full-duplex socket (/ws/agents)',
    latency: '< 15ms',
    badgeStyle: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  },
  {
    id: 'sse',
    label: 'Server-Sent Events (SSE)',
    description: 'Reactive event stream (/api/v1/agents/orchestrate/stream)',
    latency: '~ 45ms',
    badgeStyle: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
  },
  {
    id: 'rest',
    label: 'Synchronous REST (POST)',
    description: 'Synchronous JSON request-response payload',
    latency: '~ 120ms',
    badgeStyle: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  },
]

export interface ModelTierConfig {
  id: 'groq' | 'gemini'
  name: string
  modelName: string
  speed: string
  description: string
}

export const MODEL_TIERS: ModelTierConfig[] = [
  {
    id: 'groq',
    name: 'Groq LPU Engine',
    modelName: 'qwen/qwen3.8-27b',
    speed: '~ 450 tokens/sec',
    description: 'Ultra-low latency LPU hardware inference for conversational tool-calling DAGs',
  },
  {
    id: 'gemini',
    name: 'Google Gemini 2.0',
    modelName: 'gemini-2.0-flash',
    speed: '~ 180 tokens/sec',
    description: 'Deep semantic multimodal reasoning, context retrieval, and safety grounding',
  },
]
