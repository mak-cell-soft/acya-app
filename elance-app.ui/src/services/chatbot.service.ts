import type {
  ChatbotHealthResponse,
  ChatSource,
  StreamChatCallbacks,
  StreamChatParams,
} from '@/types/chatbot';

// Routed outside `/api/*` so Nginx proxies directly to Next.js without triggering
// backend TenantMiddleware on the public main domain (acya.site).
const CHATBOT_API_ENDPOINT = '/chatbot-api';

export const chatbotService = {
  /**
   * Checks backend chatbot availability & knowledge base status.
   */
  async checkHealth(signal?: AbortSignal): Promise<ChatbotHealthResponse> {
    const response = await fetch(CHATBOT_API_ENDPOINT, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });

    if (!response.ok) {
      throw new Error(`Chatbot health check failed (${response.status})`);
    }

    return (await response.json()) as ChatbotHealthResponse;
  },

  /**
   * Sends a user message to the BFF chatbot endpoint and consumes the SSE stream.
   */
  async streamMessage(
    params: StreamChatParams,
    callbacks: StreamChatCallbacks,
    signal?: AbortSignal
  ): Promise<void> {
    let response: Response;

    try {
      response = await fetch(CHATBOT_API_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          message: params.message,
          history: params.history,
          pathname: params.pathname,
        }),
        cache: 'no-store',
        signal,
      });
    } catch {
      if (signal?.aborted) {
        callbacks.onDone?.();
        return;
      }
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      callbacks.onError(
        isOffline
          ? 'Vous semblez hors ligne. Vérifiez votre connexion internet et réessayez.'
          : 'Impossible de contacter le serveur. Veuillez réessayer dans un instant.'
      );
      return;
    }

    if (!response.ok) {
      let errorMessage = "Une erreur est survenue lors de la communication avec l'assistant.";
      try {
        const payload = (await response.json()) as { error?: string };
        if (typeof payload.error === 'string' && payload.error.trim().length > 0) {
          errorMessage = payload.error;
        }
      } catch {
        if (response.status === 429) {
          errorMessage = 'Trop de messages envoyés. Patientez quelques secondes avant de réessayer.';
        } else if (response.status === 503) {
          errorMessage = "L'assistant IA est temporairement indisponible.";
        }
      }
      callbacks.onError(errorMessage);
      return;
    }

    if (!response.body) {
      callbacks.onError("La réponse en streaming n'est pas disponible.");
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let receivedDone = false;

    const processEventBlock = (block: string) => {
      const lines = block.split(/\r?\n/);
      let eventName = 'message';
      const dataLines: string[] = [];

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length === 0) return;
      const rawData = dataLines.join('\n');

      try {
        const parsed = JSON.parse(rawData) as unknown;

        if (eventName === 'sources' && Array.isArray(parsed)) {
          callbacks.onSources?.(parsed as ChatSource[]);
        } else if (eventName === 'delta' && parsed && typeof parsed === 'object') {
          const content = (parsed as { content?: unknown }).content;
          if (typeof content === 'string' && content.length > 0) {
            callbacks.onDelta(content);
          }
        } else if (eventName === 'error' && parsed && typeof parsed === 'object') {
          const message = (parsed as { message?: unknown }).message;
          callbacks.onError(
            typeof message === 'string' && message.length > 0
              ? message
              : 'La génération de la réponse a été interrompue.'
          );
          receivedDone = true;
        } else if (eventName === 'done') {
          receivedDone = true;
          callbacks.onDone?.();
        }
      } catch {
        // Ignore malformed SSE event payload
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          if (block.trim().length > 0) {
            processEventBlock(block);
          }
        }
      }

      if (buffer.trim().length > 0) {
        processEventBlock(buffer);
      }

      if (!receivedDone) {
        callbacks.onDone?.();
      }
    } catch {
      if (signal?.aborted) {
        callbacks.onDone?.();
      } else {
        callbacks.onError('La connexion au flux de réponse a été interrompue.');
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignore
      }
    }
  },
};
