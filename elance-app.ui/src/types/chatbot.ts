export type ChatRole = 'user' | 'assistant';

export interface ChatSource {
  id: string;
  title: string;
  section: string;
  fileName: string;
  snippet: string;
  score?: number;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  sources?: ChatSource[];
  isError?: boolean;
  isStreaming?: boolean;
}

export interface ChatHistoryTurn {
  role: ChatRole;
  content: string;
}

export interface ChatbotHealthResponse {
  status: 'online' | 'degraded';
  configured: boolean;
  knowledgeBaseDocs: number;
  model: string;
}

export interface StreamChatParams {
  message: string;
  history: ChatHistoryTurn[];
  pathname?: string;
}

export interface StreamChatCallbacks {
  onSources?: (sources: ChatSource[]) => void;
  onDelta: (chunk: string) => void;
  onDone?: () => void;
  onError: (message: string) => void;
}
