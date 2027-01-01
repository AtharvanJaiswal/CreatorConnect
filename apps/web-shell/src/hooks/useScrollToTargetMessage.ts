'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

export interface UseScrollToTargetMessageOptions {
  targetMessageId: string | null | undefined;
  messages: ReadonlyArray<{ id: string }>;
  loadingThread: boolean;
  containerRef: RefObject<HTMLDivElement | null>;
  onClearTargetParam?: (() => void) | undefined;
  highlightDurationMs?: number | undefined;
}

/**
 * Scrolls the target message element (`data-message-id`) smoothly into center view,
 * applies a temporary highlight state, and removes the URL query param without scroll jump.
 */
export function useScrollToTargetMessage({
  targetMessageId,
  messages,
  loadingThread,
  containerRef,
  onClearTargetParam,
  highlightDurationMs = 2500,
}: UseScrollToTargetMessageOptions): string | null {
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const handledIdRef = useRef<string | null>(null);
  const onClearRef = useRef(onClearTargetParam);
  onClearRef.current = onClearTargetParam;

  useEffect(() => {
    if (!targetMessageId || loadingThread) return;
    if (handledIdRef.current === targetMessageId) return;

    const foundInThread = messages.some((msg) => msg.id === targetMessageId);
    if (!foundInThread) return;

    let timerId: number | undefined;
    const rafId = window.requestAnimationFrame(() => {
      const root = containerRef.current ?? document;
      const candidates = root.querySelectorAll<HTMLElement>('[data-message-id]');
      let targetEl: HTMLElement | null = null;
      for (const el of candidates) {
        if (el.getAttribute('data-message-id') === targetMessageId) {
          targetEl = el;
          break;
        }
      }
      if (!targetEl) return;

      handledIdRef.current = targetMessageId;
      if (typeof targetEl.scrollIntoView === 'function') {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setHighlightedMessageId(targetMessageId);
      onClearRef.current?.();

      timerId = window.setTimeout(() => {
        setHighlightedMessageId((current) => (current === targetMessageId ? null : current));
      }, highlightDurationMs);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, [targetMessageId, messages, loadingThread, containerRef, highlightDurationMs]);

  return highlightedMessageId;
}
