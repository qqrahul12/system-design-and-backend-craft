import { Permissions } from '@/services/rbacRegistry'

export interface PageMetadata {
  path: string
  title: string
  subtitle: string
  icon: string
  badge?: string
  category: 'CUSTOMER' | 'OPERATIONS' | 'ENTERPRISE'
  requiredPermissions?: string[]
  breadcrumbs: string[]
  description?: string
}

export const PAGE_CONFIGS: Record<string, PageMetadata> = {
  '/booking': {
    path: '/booking',
    title: 'Smart Movie Booking',
    subtitle: 'High-Concurrency Reservation & AI Seat Optimization',
    icon: '🎬',
    category: 'CUSTOMER',
    breadcrumbs: ['CineMind', 'Box Office', 'Smart Booking'],
    description: 'Real-time cinema seat locking, format selection, and dynamic pricing reservation engine.',
  },
  '/concessions': {
    path: '/concessions',
    title: 'Gourmet F&B Studio',
    subtitle: 'AI Flavor Pairings, Real-Time Prep Queue & In-Seat Delivery',
    icon: '🍿',
    badge: 'NEW',
    category: 'CUSTOMER',
    breadcrumbs: ['CineMind', 'Concessions', 'Gourmet Studio'],
    description: 'Artisanal cinema dining, live kitchen display status, and seat-delivery dispatch.',
  },
  '/chat': {
    path: '/chat',
    title: 'AI Cinema Concierge',
    subtitle: 'Multi-Agent Semantic Chat, Tool Calling & Film Guidance',
    icon: '💬',
    category: 'CUSTOMER',
    breadcrumbs: ['CineMind', 'AI Concierge'],
    description: 'Natural language cinema recommendations, showtime discovery, and autonomous booking assistance.',
  },
  '/tickets': {
    path: '/tickets',
    title: 'Digital Pass Wallet',
    subtitle: 'HMAC-SHA256 Cryptographic Gate Passes & Turnstile Scanner',
    icon: '🎟️',
    badge: 'VIP',
    category: 'CUSTOMER',
    requiredPermissions: [Permissions.VIEW_TICKETS, Permissions.SCAN_GATE_PASS],
    breadcrumbs: ['CineMind', 'My Wallet', 'Digital Passes'],
    description: 'Cryptographic admission passes, Apple Wallet passes, and optical gate turnstile validator.',
  },
  '/wallet': {
    path: '/wallet',
    title: 'CineCash Digital Wallet',
    subtitle: 'Stored Value Account, Top-Up & Double-Entry Ledger',
    icon: '💳',
    badge: 'FINTECH',
    category: 'CUSTOMER',
    requiredPermissions: [Permissions.BOOK_SEATS, Permissions.ORDER_FNB],
    breadcrumbs: ['CineMind', 'My Wallet', 'CineCash'],
    description: 'Multi-currency stored value digital wallet with immutable audit ledger transactions.',
  },
  '/split': {
    path: '/split',
    title: 'SplitMoney Squad Hub',
    subtitle: 'Group Expense Splitting & 1-Click CineCash Settlement',
    icon: '👥',
    badge: 'NEW',
    category: 'CUSTOMER',
    requiredPermissions: [Permissions.BOOK_SEATS, Permissions.ORDER_FNB],
    breadcrumbs: ['CineMind', 'Squads', 'SplitMoney'],
    description: 'Cooperative cinema outings, itemized ticket & concession splitting, and CineCash balances.',
  },
  '/profile': {
    path: '/profile',
    title: 'Profile & Persona Hub',
    subtitle: 'Role Verification, Account Settings & Security Audit',
    icon: '👤',
    category: 'CUSTOMER',
    breadcrumbs: ['CineMind', 'Account Settings'],
    description: 'User profile management, active RBAC clearance verification, and credential security.',
  },
  '/manager': {
    path: '/manager',
    title: 'Operations Control Hub',
    subtitle: 'Floor Ops, Kitchen Queue, Menu Toggles & Session Security',
    icon: '📋',
    badge: 'OPS',
    category: 'OPERATIONS',
    requiredPermissions: [
      Permissions.MANAGE_THEATRE,
      Permissions.MANAGE_FNB_MENU,
      Permissions.MANAGE_RBAC,
      Permissions.DISPATCH_FNB_ORDER,
      Permissions.ADMIN_ACCESS,
    ],
    breadcrumbs: ['CineMind', 'Operations', 'Manager Desk'],
    description: 'Circuit manager control desk, live KDS kitchen routing, stock inventory toggles, and session flush.',
  },
  '/admin': {
    path: '/admin',
    title: 'Executive Studio & Analytics',
    subtitle: 'Box Office Gross, Yield Multipliers & AI Strategic Briefings',
    icon: '🛡️',
    badge: 'EXEC',
    category: 'ENTERPRISE',
    requiredPermissions: [Permissions.ADMIN_ACCESS, Permissions.VIEW_BOX_OFFICE],
    breadcrumbs: ['CineMind', 'Executive Studio', 'Analytics'],
    description: 'C-Suite box office telemetry, dynamic yield multipliers, and AI automated briefing generation.',
  },
  '/agent': {
    path: '/agent',
    title: 'Autonomous Swarm Orchestrator',
    subtitle: '7-Agent Booking DAG, Bi-Directional WebSocket & MCP Sandbox',
    icon: '🤖',
    badge: 'AI',
    category: 'ENTERPRISE',
    requiredPermissions: [Permissions.AGENT_ORCHESTRATE],
    breadcrumbs: ['CineMind', 'AI Orchestration', 'Agent Swarm'],
    description: 'Autonomous multi-agent execution pipeline, MCP tool calls, and real-time streaming traces.',
  },
  '/tracing': {
    path: '/tracing',
    title: 'APM Waterfall Telemetry',
    subtitle: 'OpenTelemetry Distributed Spans, Latency & Error Tracing',
    icon: '📊',
    badge: 'APM',
    category: 'ENTERPRISE',
    requiredPermissions: [Permissions.APM_TRACES],
    breadcrumbs: ['CineMind', 'APM Telemetry', 'Distributed Spans'],
    description: 'Distributed tracing waterfall, span latencies, and service dependency health metrics.',
  },
  '/analytics': {
    path: '/analytics',
    title: 'LLMOps & Prompt Firewall',
    subtitle: 'Semantic Cache Hit Ratios, Adversarial Defense & Token Metrics',
    icon: '⚡',
    badge: 'OPS',
    category: 'ENTERPRISE',
    requiredPermissions: [Permissions.LLMOPS_TELEMETRY],
    breadcrumbs: ['CineMind', 'LLMOps', 'Firewall & Cache'],
    description: 'Prompt injection defense telemetry, semantic embedding cache efficiency, and token monitoring.',
  },
  '/documents': {
    path: '/documents',
    title: 'Vector Knowledge Ingestion',
    subtitle: 'Semantic Chunking, Vector Embeddings & RAG Script Search',
    icon: '📚',
    badge: 'RAG',
    category: 'ENTERPRISE',
    requiredPermissions: [Permissions.RAG_INGESTION],
    breadcrumbs: ['CineMind', 'Knowledge Base', 'RAG Ingestion'],
    description: 'Vector RAG document ingestion, PDF/script parser, and cosine similarity knowledge retrieval.',
  },
  '/login': {
    path: '/login',
    title: 'Secure Access & Sign In',
    subtitle: 'Enterprise Authentication & BCrypt Credential Verification',
    icon: '🔐',
    category: 'CUSTOMER',
    breadcrumbs: ['CineMind', 'Sign In'],
    description: 'Enterprise secure credential login and PBAC session authentication.',
  },
  '/auth': {
    path: '/auth',
    title: 'Persona Verification',
    subtitle: 'Identity Verification & Role Authentication',
    icon: '🔑',
    category: 'CUSTOMER',
    breadcrumbs: ['CineMind', 'Authentication'],
    description: 'Identity verification portal and active persona credential management.',
  },
}

export function getPageMetadata(pathname: string): PageMetadata {
  const baseRoute = '/' + pathname.split('/').filter(Boolean)[0]
  return (
    PAGE_CONFIGS[baseRoute] || {
      path: pathname,
      title: 'CineMind',
      subtitle: 'Next-Gen Theatrical Intelligence Platform',
      icon: '🎬',
      category: 'CUSTOMER',
      breadcrumbs: ['CineMind', 'Overview'],
      description: 'AI-native theatrical exhibition, smart reservations, and multi-agent operations platform.',
    }
  )
}
