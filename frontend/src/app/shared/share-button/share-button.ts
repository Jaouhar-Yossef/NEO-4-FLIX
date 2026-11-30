import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';

import { Icon } from '../icon/icon';

/** How long "Link copied" stays visible. */
const COPIED_MS = 3000;

/**
 * Share a movie as a link to its details page (plan §3d: share link only; the friends/shares
 * endpoints are not used). Order: native share sheet, then clipboard, then the link shown as text.
 */
@Component({
  imports: [Icon],
  selector: 'app-share-button',
  styleUrl: './share-button.css',
  templateUrl: './share-button.html',
})
export class ShareButton {
  private readonly doc = inject(DOCUMENT);

  readonly movieId = input.required<string>();
  readonly title = input.required<string>();

  /** Locked while the share sheet is open: a second navigator.share() call throws. */
  protected readonly busy = signal(false);
  protected readonly status = signal<'idle' | 'copied' | 'manual'>('idle');
  /** Same id encoding as the API clients; logged-out users go through login and back here. */
  protected readonly url = computed(
    () => `${this.doc.location.origin}/movies/${encodeURIComponent(this.movieId())}`,
  );

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected async share(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.status.set('idle');
    clearTimeout(this.timer);
    try {
      await this.shareOrCopy();
    } finally {
      this.busy.set(false);
    }
  }

  private async shareOrCopy(): Promise<void> {
    const nav = this.doc.defaultView?.navigator;
    const url = this.url();

    if (nav?.share) {
      try {
        await nav.share({ title: this.title(), url });
        return;
      } catch (err) {
        // The user closed the share sheet: that's a choice, not an error.
        if ((err as { name?: string } | null)?.name === 'AbortError') return;
        // Any other failure (e.g. NotAllowedError): try the clipboard instead.
      }
    }

    try {
      // clipboard is undefined outside a secure context (https or localhost).
      if (!nav?.clipboard) throw new Error('Clipboard not available');
      await nav.clipboard.writeText(url);
      this.status.set('copied');
      this.timer = setTimeout(() => this.status.set('idle'), COPIED_MS);
    } catch {
      // Last resort: show the link so it can be copied by hand.
      this.status.set('manual');
    }
  }
}
