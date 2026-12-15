'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ChatAssistantIcon } from './ChatAssistantIcon';

export interface ChatLauncherProps {
  isOpen: boolean;
  hasUnreadWelcome: boolean;
  isMinimized?: boolean;
  unreadCount?: number;
  onClick: () => void;
  panelId: string;
  className?: string;
}

const ICON_TRANSITION = {
  type: 'spring' as const,
  duration: 0.3,
  bounce: 0,
};

export function ChatLauncher({
  isOpen,
  hasUnreadWelcome,
  isMinimized = false,
  unreadCount = 0,
  onClick,
  panelId,
  className,
}: ChatLauncherProps) {
  const showWelcomeDot = !isOpen && hasUnreadWelcome;
  const showMinimizedCount = !isOpen && isMinimized && unreadCount > 0;

  return (
    <div
      className={cn(
        'fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-40 print:hidden',
        className
      )}
    >
      <motion.button
        type="button"
        onClick={onClick}
        aria-label={isOpen ? "Fermer l'assistant IA Élancé" : "Ouvrir l'assistant IA Élancé"}
        aria-expanded={isOpen}
        aria-controls={panelId}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
        className={cn(
          'group relative flex h-14 w-14 items-center justify-center rounded-full cursor-pointer',
          isOpen
            ? 'bg-gradient-to-br from-[#06B6D4] via-[#2563EB] to-[#4F46E5] text-white shadow-[0_12px_28px_-4px_rgba(37,99,235,0.45),0_4px_12px_-2px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.24)]'
            : 'bg-transparent text-corp-blue-600 drop-shadow-[0_8px_18px_rgba(37,99,235,0.28)] hover:drop-shadow-[0_12px_24px_rgba(37,99,235,0.4)]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-corp-blue-600 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          'transition-[background-color,filter,box-shadow] duration-200'
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          {isOpen ? (
            <motion.span
              key="close-icon"
              initial={{ opacity: 0, scale: 0.25, filter: 'blur(4px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.25, filter: 'blur(4px)' }}
              transition={ICON_TRANSITION}
              className="flex items-center justify-center"
            >
              <X className="h-6 w-6 stroke-[2.2]" aria-hidden="true" />
            </motion.span>
          ) : (
            <motion.span
              key="assistant-icon"
              initial={{ opacity: 0, scale: 0.25, filter: 'blur(4px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.25, filter: 'blur(4px)' }}
              transition={ICON_TRANSITION}
              className="flex items-center justify-center"
            >
              <ChatAssistantIcon size="lg" className="h-12 w-12" />
            </motion.span>
          )}
        </AnimatePresence>

        {/* Subtle notification indicator for initial welcome message */}
        {showWelcomeDot && (
          <span
            className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5"
            aria-hidden="true"
          >
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-corp-cyan opacity-75" />
            <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white" />
          </span>
        )}

        {/* Active minimized conversation indicator */}
        {!showWelcomeDot && showMinimizedCount && (
          <span
            className="pointer-events-none absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-corp-blue-600 px-1 text-[10px] font-semibold tabular-nums text-white ring-2 ring-white"
            aria-hidden="true"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </motion.button>
    </div>
  );
}
