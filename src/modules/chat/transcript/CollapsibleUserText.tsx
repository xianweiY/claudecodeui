import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { ChatMessage } from '@/shared/types';
import { useIsExportingTranscript } from '@/modules/chat/context/TranscriptRenderContext';

/** Ten lines of chat text (`prose-sm`, 24px a line). */
const COLLAPSED_HEIGHT_PX = 240;

/** Up to two lines over, the button would take the space collapsing saves. */
const MAX_WHOLE_HEIGHT_PX = COLLAPSED_HEIGHT_PX + 48;

/**
 * Messages the reader opened. A row's content unmounts while it is scrolled
 * away, which drops component state: without this the message would come back
 * collapsed, and everything under it would jump.
 */
const openedMessages = new WeakSet<ChatMessage>();

type CollapsibleUserTextProps = {
  message: ChatMessage;
  children: ReactNode;
};

function CollapsibleText({ message, children }: CollapsibleUserTextProps) {
  const { t } = useTranslation('chat');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(() => openedMessages.has(message));
  // Null until measured, which happens before the first paint.
  const [isLong, setIsLong] = useState<boolean | null>(null);

  // Measured rather than guessed from the text: how many lines a message takes
  // depends on the bubble's width, the chat font and the markdown in it.
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return undefined;

    const measure = () => setIsLong(content.offsetHeight > MAX_WHOLE_HEIGHT_PX);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  // Also runs when a history reload swaps the message object under an open row.
  useEffect(() => {
    if (isOpen) {
      openedMessages.add(message);
    } else {
      openedMessages.delete(message);
    }
  }, [isOpen, message]);

  const handleToggle = () => {
    flushSync(() => setIsOpen(!isOpen));
    if (isOpen) {
      // The button sits at the end of the text, so collapsing from there would
      // leave the reader somewhere further down the conversation.
      rootRef.current?.scrollIntoView({ block: 'nearest' });
    }
  };

  const isCollapsed = isLong === true && !isOpen;
  // The unmeasured first commit is already cut to about its final height, so
  // whatever reads the transcript's height in that commit is not misled.
  const isClipped = isCollapsed || (isLong === null && !isOpen);

  return (
    <div ref={rootRef} className="scroll-mt-4">
      <div
        data-collapsible-clip=""
        className={isClipped ? 'overflow-hidden' : undefined}
        style={{
          maxHeight: isClipped ? (isCollapsed ? COLLAPSED_HEIGHT_PX : MAX_WHOLE_HEIGHT_PX) : undefined,
          maskImage: isCollapsed ? 'linear-gradient(to bottom, black calc(100% - 3rem), transparent)' : undefined,
        }}
      >
        <div ref={contentRef}>{children}</div>
      </div>
      {isLong && (
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="mt-1 flex items-center gap-1 rounded py-0.5 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-ring"
        >
          <ChevronDown aria-hidden className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          {isOpen ? t('message.showLess') : t('message.showMore')}
        </button>
      )}
    </div>
  );
}

/**
 * Used by chat's MessageComponent around the text of a user turn, so that a
 * pasted log or document opens as its first lines instead of filling the
 * transcript. An exported transcript has nothing to click and keeps it whole.
 */
export default function CollapsibleUserText({ message, children }: CollapsibleUserTextProps) {
  const isExporting = useIsExportingTranscript();
  return isExporting ? <>{children}</> : <CollapsibleText message={message}>{children}</CollapsibleText>;
}
