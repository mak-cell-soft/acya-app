'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface ChatAssistantIconProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

/**
 * Branded Élancé AI assistant icon using /chat-bot.png (cyan-to-blue corporate palette).
 */
export function ChatAssistantIcon({ className, size = 'md' }: ChatAssistantIconProps) {
  const sizeClass =
    size === 'xs'
      ? 'h-5 w-5'
      : size === 'sm'
        ? 'h-6 w-6'
        : size === 'lg'
          ? 'h-9 w-9'
          : 'h-8 w-8';

  return (
    <img
      src="/chat-bot.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn('object-contain select-none shrink-0', sizeClass, className)}
    />
  );
}
