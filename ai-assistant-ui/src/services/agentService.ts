import { AI_REQUEST, apiClient, openEventStream, WS_BASE } from './apiClient';

export interface AgentPersona {
  id: string;
  name: string;
  avatar: string;
  role: string;
  description: string;
  assignedTools: string[];
  modelTier: string;
}

export interface AgentExecutionStep {
  stepIndex: number;
  agentId: string;
  agentName: string;
  avatar: string;
  action: string;
  thought: string;
  toolName: string | null;
  toolInput: Record<string, unknown> | null;
  toolOutput: string;
  isError: boolean;
  durationMs: number;
  timestamp: string;
}

/** What the swarm bought. Every field is null when nothing was bought. */
export interface SwarmFulfillment {
  ticketId?: string | null;
  txnId?: string | null;
  movieTitle?: string | null;
  showTime?: string | null;
  auditorium?: string | null;
  seats?: string[] | null;
  totalPaid?: number | null;
  orderId?: string | null;
}

export interface OrchestrationResult extends SwarmFulfillment {
  objective: string;
  finalSynthesis: string;
  steps: AgentExecutionStep[];
  totalDurationMs: number;
  success: boolean;
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties?: Record<string, { type: string; description: string }>;
    required?: string[];
  };
}

export interface McpResponse {
  result?: { tools?: McpTool[]; [key: string]: unknown };
  error?: { code: number; message: string };
}

export const agentService = {
  getRoster: (): Promise<AgentPersona[]> =>
    apiClient.get<AgentPersona[]>('/api/v1/agents/roster'),

  orchestrate: (payload: { objective: string; model?: string }): Promise<OrchestrationResult> =>
    apiClient.post<OrchestrationResult>('/api/v1/agents/orchestrate', payload, AI_REQUEST),

  /** The caller must close the returned stream. */
  streamOrchestration: (objective: string, model: string): EventSource =>
    openEventStream(`/api/v1/agents/orchestrate/stream?${new URLSearchParams({ objective, model })}`),

  /** The browser attaches the session cookie to the WebSocket handshake. */
  openSocket: (): WebSocket => new WebSocket(`${WS_BASE}/ws/agents`),

  callMcp: (method: string, params?: Record<string, unknown>): Promise<McpResponse> =>
    apiClient.post<McpResponse>('/api/v1/mcp', { jsonrpc: '2.0', id: Date.now(), method, params }, AI_REQUEST),
};
