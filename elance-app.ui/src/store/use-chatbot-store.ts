'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ChatMessage, ChatSource } from '@/types/chatbot';

interface ChatbotState {
  isOpen: boolean;
  isMinimized: boolean;
  hasUnreadWelcome: boolean;
  messages: ChatMessage[];
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  minimize: () => void;
  close: () => void;
  dismissWelcomeBadge: () => void;
  addMessage: (message: ChatMessage) => void;
  appendMessageDelta: (id: string, delta: string) => void;
  setMessageSources: (id: string, sources: ChatSource[]) => void;
  finalizeMessage: (id: string, options?: { isError?: boolean; fallbackContent?: string }) => void;
  clearConversation: () => void;
}

const MAX_PERSISTED_MESSAGES = 40;

export const useChatbotStore = create<ChatbotState>()(
  persist(
    (set) => ({
      isOpen: false,
      isMinimized: false,
      hasUnreadWelcome: true,
      messages: [],

      setOpen: (open) =>
        set((state) => ({
          isOpen: open,
          isMinimized: open ? false : state.isMinimized,
          hasUnreadWelcome: open ? false : state.hasUnreadWelcome,
        })),

      toggleOpen: () =>
        set((state) => {
          const nextOpen = !state.isOpen || state.isMinimized;
          return {
            isOpen: nextOpen,
            isMinimized: false,
            hasUnreadWelcome: nextOpen ? false : state.hasUnreadWelcome,
          };
        }),

      minimize: () =>
        set({
          isOpen: false,
          isMinimized: true,
          hasUnreadWelcome: false,
        }),

      close: () =>
        set({
          isOpen: false,
          isMinimized: false,
          hasUnreadWelcome: false,
        }),

      dismissWelcomeBadge: () => set({ hasUnreadWelcome: false }),

      addMessage: (message) =>
        set((state) => ({
          messages: [...state.messages, message].slice(-MAX_PERSISTED_MESSAGES),
        })),

      appendMessageDelta: (id, delta) =>
        set((state) => ({
          messages: state.messages.map((msg) =>
            msg.id === id ? { ...msg, content: msg.content + delta } : msg
          ),
        })),

      setMessageSources: (id, sources) =>
        set((state) => ({
          messages: state.messages.map((msg) =>
            msg.id === id ? { ...msg, sources } : msg
          ),
        })),

      finalizeMessage: (id, options) =>
        set((state) => ({
          messages: state.messages.map((msg) => {
            if (msg.id !== id) return msg;
            const nextContent =
              msg.content.trim().length > 0
                ? msg.content
                : options?.fallbackContent ?? msg.content;
            return {
              ...msg,
              content: nextContent,
              isStreaming: false,
              isError: options?.isError ?? msg.isError ?? false,
            };
          }),
        })),

      clearConversation: () =>
        set({
          messages: [],
        }),
    }),
    {
      name: 'elance-ai-chatbot-session',
      storage: createJSONStorage(() => {
        if (typeof window === 'undefined') {
          return {
            getItem: () => null,
            setItem: () => {},
            removeItem: () => {},
          };
        }
        return window.sessionStorage;
      }),
      partialize: (state) => ({
        hasUnreadWelcome: state.hasUnreadWelcome,
        // Never persist an in-flight streaming flag across reloads
        messages: state.messages
          .filter((msg) => !msg.isStreaming)
          .slice(-MAX_PERSISTED_MESSAGES),
      }),
    }
  )
);
