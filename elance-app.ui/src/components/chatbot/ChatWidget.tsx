'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUp,
  CalendarCheck2,
  ChevronDown,
  FileText,
  Minus,
  Phone,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { chatbotService } from '@/services/chatbot.service';
import { useChatbotStore } from '@/store/use-chatbot-store';
import type { ChatHistoryTurn, ChatMessage, ChatSource } from '@/types/chatbot';
import { ChatAssistantIcon } from './ChatAssistantIcon';
import { ChatLauncher } from './ChatLauncher';
import { ChatMarkdown } from './ChatMarkdown';

export interface ChatWidgetProps {
  assistantName?: string;
  welcomeMessage?: string;
  suggestedQuestions?: string[];
  className?: string;
}

const DEFAULT_ASSISTANT_NAME = 'Assistant Élancé IA';

const DEFAULT_WELCOME_MESSAGE =
  "Bonjour ! Je suis l'assistant IA d'Élancé by ACYA. Je peux vous présenter notre solution ERP, vous expliquer ses fonctionnalités et vous accompagner dans la découverte de nos modules.";

const DEFAULT_SUGGESTED_QUESTIONS = [
  'Quels sont les modules disponibles dans Élancé ?',
  "Quels sont les tarifs de l'abonnement ?",
  'Comment fonctionne la gestion du stock bois en M³ ?',
  'Élancé permet-il de gérer les chantiers BTP ?',
  "Comment fonctionne l'intégration avec Qwerty ?",
  'Comment demander une démonstration ?',
];

function createMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatMessageTime(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoDate));
  } catch {
    return '';
  }
}

function SourcesDisclosure({ sources }: { sources: ChatSource[] }) {
  const [expanded, setExpanded] = useState(false);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-2.5 border-t border-slate-200/70 pt-2">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        aria-expanded={expanded}
      >
        <FileText className="h-3.5 w-3.5 text-corp-blue-600" aria-hidden="true" />
        <span className="tabular-nums">
          {sources.length === 1 ? '1 source consultée' : `${sources.length} sources consultées`}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 transition-transform duration-200',
            expanded && 'rotate-180'
          )}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <ul className="mt-2 space-y-1.5">
          {sources.map((src) => (
            <li
              key={src.id}
              className="rounded-lg bg-slate-50/90 px-2.5 py-2 text-[11.5px] leading-snug border border-slate-200/70"
            >
              <div className="font-semibold text-slate-800">{src.section}</div>
              <div className="text-[11px] text-slate-500">{src.title}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 py-1" role="status" aria-label="Génération de la réponse">
      <span className="h-1.5 w-1.5 rounded-full bg-corp-cyan animate-bounce [animation-delay:-0.24s]" />
      <span className="h-1.5 w-1.5 rounded-full bg-corp-blue-600 animate-bounce [animation-delay:-0.12s]" />
      <span className="h-1.5 w-1.5 rounded-full bg-[#4F46E5] animate-bounce" />
    </div>
  );
}

export function ChatWidget({
  assistantName = DEFAULT_ASSISTANT_NAME,
  welcomeMessage = DEFAULT_WELCOME_MESSAGE,
  suggestedQuestions = DEFAULT_SUGGESTED_QUESTIONS,
  className,
}: ChatWidgetProps) {
  const panelId = useId();
  const pathname = usePathname();

  const {
    isOpen,
    isMinimized,
    hasUnreadWelcome,
    messages,
    toggleOpen,
    minimize,
    close,
    addMessage,
    appendMessageDelta,
    setMessageSources,
    finalizeMessage,
    clearConversation,
  } = useChatbotStore();

  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [serviceStatus, setServiceStatus] = useState<'checking' | 'online' | 'degraded'>('checking');

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isNearBottomRef = useRef(true);

  // Check backend status when widget is opened
  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    chatbotService
      .checkHealth(controller.signal)
      .then((health) => {
        setServiceStatus(health.status === 'online' ? 'online' : 'degraded');
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setServiceStatus('degraded');
        }
      });

    return () => controller.abort();
  }, [isOpen]);

  // Focus input when opening panel
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Keyboard shortcut: Escape minimizes when open
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        minimize();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, minimize]);

  // Cleanup active stream on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [inputValue]);

  // Smooth auto-scroll on new content when user is near the bottom
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !isNearBottomRef.current) return;
    container.scrollTop = container.scrollHeight;
  }, [messages, isOpen]);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 80;
  }, []);

  const stopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
  }, []);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isStreaming) return;

      setInputValue('');
      setLastFailedPrompt(null);
      isNearBottomRef.current = true;

      // Capture clean history before appending the new turn
      const history: ChatHistoryTurn[] = messages
        .filter((m) => !m.isError && !m.isStreaming && m.content.trim().length > 0)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      const userMsg: ChatMessage = {
        id: createMessageId(),
        role: 'user',
        content: text,
        createdAt: new Date().toISOString(),
      };

      const assistantId = createMessageId();
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        createdAt: new Date().toISOString(),
        isStreaming: true,
      };

      addMessage(userMsg);
      addMessage(assistantPlaceholder);
      setIsStreaming(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      await chatbotService.streamMessage(
        {
          message: text,
          history,
          pathname: pathname || undefined,
        },
        {
          onSources: (sources) => {
            setMessageSources(assistantId, sources);
          },
          onDelta: (chunk) => {
            appendMessageDelta(assistantId, chunk);
          },
          onDone: () => {
            finalizeMessage(assistantId, {
              fallbackContent:
                "Je n'ai pas pu générer de réponse pour le moment. Veuillez reformuler votre question.",
            });
            setIsStreaming(false);
            abortControllerRef.current = null;
          },
          onError: (errorMessage) => {
            setLastFailedPrompt(text);
            finalizeMessage(assistantId, {
              isError: true,
              fallbackContent: errorMessage,
            });
            setIsStreaming(false);
            abortControllerRef.current = null;
          },
        },
        controller.signal
      );
    },
    [
      addMessage,
      appendMessageDelta,
      finalizeMessage,
      isStreaming,
      messages,
      pathname,
      setMessageSources,
    ]
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void sendMessage(inputValue);
  };

  const handleTextareaKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(inputValue);
    }
  };

  const handleClear = () => {
    stopStreaming();
    setLastFailedPrompt(null);
    clearConversation();
  };

  const statusMeta =
    serviceStatus === 'degraded'
      ? { dot: 'bg-amber-400', label: 'Configuration requise' }
      : { dot: 'bg-emerald-400', label: 'En ligne' };

  const hasConversation = messages.length > 0;

  return (
    <>
      {/* Mobile backdrop overlay */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="chat-mobile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={minimize}
            className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[2px] sm:hidden print:hidden"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Responsive Chat Window */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.section
            key="chat-panel"
            id={panelId}
            role="dialog"
            aria-label={assistantName}
            aria-modal="false"
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
            className={cn(
              'fixed z-50 flex flex-col overflow-hidden bg-white text-slate-900 font-sans print:hidden',
              // Mobile: sleek bottom-sheet layout
              'inset-x-0 bottom-0 h-[88dvh] rounded-t-2xl',
              // Desktop: floating SaaS panel anchored above the launcher
              'sm:inset-x-auto sm:bottom-24 sm:right-6 sm:h-[min(620px,calc(100dvh-7.5rem))] sm:w-[408px] sm:max-w-[calc(100vw-2.5rem)] sm:rounded-2xl',
              // Layered shadows instead of harsh borders
              'shadow-[0_24px_60px_-12px_rgba(3,10,28,0.24),0_8px_24px_-6px_rgba(3,10,28,0.12),0_0_0_1px_rgba(15,23,42,0.08)]',
              className
            )}
          >
            {/* Mobile sheet handle */}
            <div className="flex justify-center pt-2 pb-0.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-slate-300/80" />
            </div>

            {/* Header */}
            <header className="flex items-center justify-between gap-3 bg-gradient-to-r from-white via-white to-corp-blue-50/70 px-4 py-3.5 border-b border-corp-blue-100/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-transparent">
                  <ChatAssistantIcon size="lg" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[14.5px] font-semibold tracking-tight text-slate-900 leading-tight">
                    {assistantName}
                  </h2>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <span
                      className={cn('inline-block h-2 w-2 rounded-full', statusMeta.dot)}
                      aria-hidden="true"
                    />
                    <span className="truncate">{statusMeta.label}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                {hasConversation && (
                  <button
                    type="button"
                    onClick={handleClear}
                    title="Nouvelle conversation"
                    aria-label="Effacer la conversation"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-corp-blue-50 hover:text-corp-blue-700 active:scale-[0.96] transition-[background-color,color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-corp-blue-600"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={minimize}
                  title="Réduire"
                  aria-label="Réduire la fenêtre de chat"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-corp-blue-50 hover:text-corp-blue-700 active:scale-[0.96] transition-[background-color,color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-corp-blue-600"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={close}
                  title="Fermer"
                  aria-label="Fermer la fenêtre de chat"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-corp-blue-50 hover:text-corp-blue-700 active:scale-[0.96] transition-[background-color,color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-corp-blue-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Messages & Welcome Area */}
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto bg-[#FAFBFD] px-4 py-4 space-y-4"
              aria-live="polite"
              aria-relevant="additions text"
            >
              {/* Welcome Card */}
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="flex items-start gap-2.5"
              >
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center bg-transparent">
                  <ChatAssistantIcon size="md" className="h-7 w-7" />
                </div>
                <div className="max-w-[88%] rounded-2xl rounded-tl-md bg-white px-3.5 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.05)]">
                  <p className="text-[13.5px] leading-relaxed text-slate-700">{welcomeMessage}</p>
                </div>
              </motion.div>

              {/* Suggested Questions (visible before first user message) */}
              {!hasConversation && suggestedQuestions.length > 0 && (
                <div className="pl-10 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Questions fréquentes
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {suggestedQuestions.map((question, idx) => (
                      <motion.button
                        key={question}
                        type="button"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, delay: 0.05 * (idx + 1) }}
                        onClick={() => void sendMessage(question)}
                        disabled={isStreaming}
                        className={cn(
                          'w-full text-left rounded-xl bg-white px-3 py-2.5 text-[13px] font-medium text-slate-700',
                          'shadow-[0_1px_2px_rgba(15,23,42,0.05),0_0_0_1px_rgba(15,23,42,0.07)]',
                          'hover:text-corp-blue-700 hover:bg-corp-blue-50/40 hover:shadow-[0_4px_12px_-2px_rgba(37,99,235,0.16),0_0_0_1px_rgba(37,99,235,0.3)]',
                          'active:scale-[0.98] transition-[background-color,color,box-shadow,transform] duration-150 cursor-pointer',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-corp-blue-600'
                        )}
                      >
                        {question}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {/* Conversation History */}
              {messages.map((msg) => {
                const isUser = msg.role === 'user';

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex flex-col items-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-br from-[#06B6D4] via-[#2563EB] to-[#4F46E5] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.38)]">
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      </div>
                      <span className="mt-1 px-1 text-[10.5px] tabular-nums text-slate-400">
                        {formatMessageTime(msg.createdAt)}
                      </span>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-2.5">
                    <div
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                        msg.isError
                          ? 'bg-red-50 text-red-600 ring-1 ring-red-100'
                          : 'bg-transparent'
                      )}
                    >
                      {msg.isError ? (
                        <AlertCircle className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChatAssistantIcon size="md" className="h-7 w-7" />
                      )}
                    </div>

                    <div className="min-w-0 max-w-[88%]">
                      <div
                        className={cn(
                          'rounded-2xl rounded-tl-md px-3.5 py-3',
                          msg.isError
                            ? 'bg-red-50/90 text-red-800 shadow-[0_1px_3px_rgba(220,38,38,0.08),0_0_0_1px_rgba(220,38,38,0.18)]'
                            : 'bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.05)]'
                        )}
                      >
                        {msg.isStreaming && msg.content.length === 0 ? (
                          <TypingIndicator />
                        ) : msg.isError ? (
                          <div className="space-y-2.5">
                            <p className="text-[13px] leading-relaxed">{msg.content}</p>
                            <div className="flex flex-wrap items-center gap-2">
                              {lastFailedPrompt && (
                                <button
                                  type="button"
                                  onClick={() => void sendMessage(lastFailedPrompt)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 shadow-xs ring-1 ring-red-200 hover:bg-red-50 active:scale-[0.96] transition-[background-color,transform] cursor-pointer"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Réessayer
                                </button>
                              )}
                              <Link
                                href="/contact"
                                onClick={minimize}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-corp-blue-700 shadow-xs ring-1 ring-corp-blue-200 hover:bg-corp-blue-50 active:scale-[0.96] transition-[background-color,transform]"
                              >
                                Contacter ACYA
                              </Link>
                            </div>
                          </div>
                        ) : (
                          <>
                            <ChatMarkdown content={msg.content} />
                            {msg.isStreaming && (
                              <span
                                className="ml-0.5 inline-block h-3.5 w-1.5 align-middle rounded-xs bg-corp-blue-600 animate-pulse"
                                aria-hidden="true"
                              />
                            )}
                            {!msg.isStreaming && msg.sources && msg.sources.length > 0 && (
                              <SourcesDisclosure sources={msg.sources} />
                            )}
                          </>
                        )}
                      </div>

                      {!msg.isStreaming && (
                        <span className="mt-1 block px-1 text-[10.5px] tabular-nums text-slate-400">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Composer Input */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-slate-100 bg-white px-3.5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0"
            >
              <div className="flex items-end gap-2 rounded-xl bg-slate-50/90 p-1.5 ring-1 ring-slate-200/90 focus-within:bg-white focus-within:ring-2 focus-within:ring-corp-blue-600/70 transition-[background-color,box-shadow] duration-150">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleTextareaKeyDown}
                  placeholder="Posez votre question sur Élancé..."
                  aria-label="Votre message à l'assistant IA"
                  maxLength={2000}
                  disabled={isStreaming}
                  className="max-h-[120px] min-h-[38px] flex-1 resize-none bg-transparent px-2.5 py-2 text-[13.5px] leading-snug text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
                />

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    aria-label="Arrêter la génération"
                    title="Arrêter"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.96] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-corp-blue-600"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={inputValue.trim().length === 0}
                    aria-label="Envoyer le message"
                    title="Envoyer (Entrée)"
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white transition-[opacity,transform,filter] duration-150',
                      'bg-gradient-to-br from-[#06B6D4] via-[#2563EB] to-[#4F46E5] hover:brightness-105 active:scale-[0.96] cursor-pointer',
                      'disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-corp-blue-600'
                    )}
                  >
                    <ArrowUp className="h-4 w-4 stroke-[2.4]" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
                <span className="truncate">Assistant IA Élancé · Base de connaissances</span>
                <div className="flex items-center gap-2.5 shrink-0">
                  <Link
                    href="/contact"
                    onClick={minimize}
                    className="inline-flex items-center gap-1 font-medium text-corp-blue-600 hover:text-corp-blue-700 transition-colors"
                  >
                    <CalendarCheck2 className="h-3 w-3" aria-hidden="true" />
                    Démo
                  </Link>
                  <a
                    href="tel:+21651625352"
                    className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-corp-blue-600 transition-colors tabular-nums"
                    aria-label="Appeler ACYA Consulting au +216 51 625 352"
                  >
                    <Phone className="h-3 w-3" aria-hidden="true" />
                    +216 51 625 352
                  </a>
                </div>
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating Launcher Button (hidden on mobile while full sheet is open) */}
      <ChatLauncher
        isOpen={isOpen}
        hasUnreadWelcome={hasUnreadWelcome}
        isMinimized={isMinimized}
        unreadCount={messages.filter((m) => m.role === 'assistant' && !m.isError).length}
        onClick={toggleOpen}
        panelId={panelId}
        className={cn(isOpen && 'hidden sm:block')}
      />
    </>
  );
}
