import { buildAliasClipboard } from '@qrmaster/core';

/**
 * Copies an alias as a rich hyperlink: the visible/copied text is the alias,
 * while the full short link is attached behind it (text/html) so pasting into
 * rich editors shows the name as a clickable link. Plain-text targets receive
 * the alias itself; use `copyPlainText` when the full URL is needed.
 */
export async function copyAliasAsLink(alias: string, url: string): Promise<void> {
  const { html, plain } = buildAliasClipboard(alias, url);

  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ]);
      return;
    } catch {
      // Rich clipboard writes can be blocked by permissions or browser support.
      // Fall back to the copy event below, which can still set both flavours.
    }
  }

  const holder = document.createElement('div');
  holder.setAttribute('aria-hidden', 'true');
  holder.style.position = 'fixed';
  holder.style.left = '-9999px';
  holder.style.top = '0';
  holder.style.opacity = '0';
  holder.style.pointerEvents = 'none';
  holder.textContent = alias;
  document.body.appendChild(holder);

  const selection = window.getSelection();
  const previous = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  const onCopy = (event: ClipboardEvent) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/html', html);
    event.clipboardData.setData('text/plain', plain);
    event.preventDefault();
  };

  try {
    const range = document.createRange();
    range.selectNodeContents(holder);
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.addEventListener('copy', onCopy, true);
    const copied = document.execCommand('copy');
    if (copied) return;
  } catch {
    // Fall through to plain text below.
  } finally {
    document.removeEventListener('copy', onCopy, true);
    holder.remove();
    if (previous && selection) {
      selection.removeAllRanges();
      selection.addRange(previous);
    } else {
      selection?.removeAllRanges();
    }
  }

  await navigator.clipboard.writeText(plain);
}

/** Copies plain text (used when the full short URL itself is needed). */
export async function copyPlainText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}
