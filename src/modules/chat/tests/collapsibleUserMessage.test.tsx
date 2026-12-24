import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '@/modules/i18n';
import { TranscriptRenderContext } from '@/modules/chat/context/TranscriptRenderContext';
import MessageComponent from '@/modules/chat/transcript/MessageComponent';
import { UiPreferencesProvider } from '@/shared/context/UiPreferencesContext';
import type { ChatMessage } from '@/shared/types';

const LINE_HEIGHT_PX = 24;

const messageOf = (lineCount: number, fields: Partial<ChatMessage> = {}): ChatMessage => ({
  type: 'user',
  content: Array.from({ length: lineCount }, (_, index) => `line ${index + 1}`).join('\n'),
  timestamp: '2026-01-01T00:00:00.000Z',
  ...fields,
});

const renderMessage = (message: ChatMessage, isExporting = false) =>
  render(
    <UiPreferencesProvider>
      <TranscriptRenderContext.Provider value={{ isExporting }}>
        <MessageComponent message={message} prevMessage={null} createDiff={() => []} provider="claude" />
      </TranscriptRenderContext.Provider>
    </UiPreferencesProvider>,
  );

const showMore = () => screen.queryByRole('button', { name: 'Show more' });
const showLess = () => screen.queryByRole('button', { name: 'Show less' });

describe('a long user message', () => {
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    // jsdom lays nothing out, so an element is as tall as the lines it holds.
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return (this.textContent?.match(/line \d+/g)?.length ?? 0) * LINE_HEIGHT_PX;
    });
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    scrollIntoView.mockReset();
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  });

  it('opens cut to ten lines, and shows the rest on request', () => {
    const { container } = renderMessage(messageOf(200));
    const clip = container.querySelector<HTMLElement>('[data-collapsible-clip]');

    expect(clip?.style.maxHeight).toBe(`${10 * LINE_HEIGHT_PX}px`);
    expect(showMore()?.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(showMore()!);
    expect(clip?.style.maxHeight).toBe('');
    expect(showLess()?.getAttribute('aria-expanded')).toBe('true');
  });

  it('goes back to the start of the message when collapsed from its far end', () => {
    renderMessage(messageOf(200));

    fireEvent.click(showMore()!);
    expect(scrollIntoView).not.toHaveBeenCalled();

    fireEvent.click(showLess()!);
    expect(showMore()).not.toBeNull();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('stays open after its row scrolls out of the mounted band and back', () => {
    const message = messageOf(200);
    const first = renderMessage(message);
    fireEvent.click(showMore()!);
    first.unmount();

    const second = renderMessage(message);
    expect(showLess()).not.toBeNull();
    fireEvent.click(showLess()!);
    second.unmount();

    renderMessage(message);
    expect(showMore()).not.toBeNull();
  });

  it('is left whole when collapsing would hide only a line or two', () => {
    const { container } = renderMessage(messageOf(12));

    expect(showMore()).toBeNull();
    expect(container.querySelector<HTMLElement>('[data-collapsible-clip]')?.style.maxHeight).toBe('');
  });

  it('is left whole in an exported transcript, which has nothing to click', () => {
    const { container } = renderMessage(messageOf(200), true);

    expect(showMore()).toBeNull();
    expect(container.querySelector('[data-collapsible-clip]')).toBeNull();
    expect(container.textContent).toContain('line 200');
  });

  it('does not affect the replies', () => {
    renderMessage(messageOf(200, { type: 'assistant' }));

    expect(showMore()).toBeNull();
  });
});
