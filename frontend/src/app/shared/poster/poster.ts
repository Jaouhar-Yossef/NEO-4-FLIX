import { Component, computed, input, linkedSignal } from '@angular/core';

/**
 * Movie poster (ADR 0003). With a posterUrl: the image. Without one, or if the image fails
 * (offline, CSP-blocked host, dead link): a generated poster, a gradient picked from the first
 * genre plus the title's initials, CSS only.
 * Decorative: the card shows the title as text, so screen readers skip this (alt="").
 */
@Component({
  selector: 'app-poster',
  host: { 'aria-hidden': 'true', '[style.--hue]': 'hue()' },
  template: `
    @if (showImage()) {
      <img [src]="posterUrl()" alt="" loading="lazy" decoding="async" (error)="failed.set(true)" />
    } @else {
      <span class="initials">{{ initials() }}</span>
      @if (genres().length) {
        <span class="genre">{{ genres()[0] }}</span>
      }
    }
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      aspect-ratio: 2 / 3;
      overflow: hidden;
      padding: var(--space-3);
      background: linear-gradient(160deg, hsl(var(--hue) 55% 32%), hsl(calc(var(--hue) + 40) 60% 10%));
      color: #fff;
      container-type: inline-size;
    }
    /* The image covers the whole poster box, padding included. */
    img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    /* Sized by the poster's own width (cqi): fits a 56px thumbnail and a 220px details poster. */
    .initials { font-size: max(1rem, 28cqi); font-weight: 800; letter-spacing: 0.05em; opacity: 0.9; }
    .genre { align-self: flex-start; padding: 0 var(--space-2); font-size: var(--fs-sm); background: rgb(0 0 0 / 0.45); border-radius: var(--radius); }
  `,
})
export class Poster {
  readonly title = input.required<string>();
  readonly genres = input<string[]>([]);
  readonly posterUrl = input<string | null | undefined>(null);

  /** Set when the image fails to load; reset when the URL changes (another movie). */
  protected readonly failed = linkedSignal({ source: this.posterUrl, computation: () => false });
  protected readonly showImage = computed(() => !!this.posterUrl() && !this.failed());

  /** Same genre, same color on every card: hue from the genre name (or the title). */
  protected readonly hue = computed(() => {
    const key = this.genres()[0] ?? this.title();
    let sum = 0;
    for (const ch of key) sum += ch.charCodeAt(0);
    return (sum * 37) % 360;
  });

  /** First letter of the first two words: "The Matrix" -> "TM". */
  protected readonly initials = computed(() =>
    this.title()
      .split(/\s+/)
      .filter((w) => /[\p{L}\p{N}]/u.test(w))
      .slice(0, 2)
      .map((w) => w.match(/[\p{L}\p{N}]/u)![0].toUpperCase())
      .join(''),
  );
}
