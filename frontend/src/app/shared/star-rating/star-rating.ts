import { DecimalPipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';

import { Icon } from '../icon/icon';

/**
 * Stars, two modes:
 * - display (default): filled stars + "4.3/5 (12 ratings)" as text. The stars are hidden from
 *   screen readers; the text carries the value (color/shape is never the only signal).
 * - interactive: 5 toggle buttons with aria-pressed, emits rate(n). Buttons, not radios: native
 *   radios fire change on every arrow key, so arrowing from 1 to 4 would save 3 ratings.
 */
@Component({
  selector: 'app-star-rating',
  imports: [DecimalPipe, Icon],
  template: `
    @if (interactive()) {
      <div class="stars interactive" role="group" aria-label="Rate this movie from 1 to 5">
        @for (s of stars; track s) {
          <button
            type="button"
            [class.on]="s <= filled()"
            [attr.aria-pressed]="s === value()"
            [attr.aria-label]="s + ' out of 5'"
            [disabled]="disabled()"
            (click)="rate.emit(s)"
          >
            <app-icon [name]="s <= filled() ? 'star-filled' : 'star'" />
          </button>
        }
      </div>
    } @else if (value() !== null) {
      <span class="stars" aria-hidden="true">
        @for (s of stars; track s) {
          <app-icon [class.on]="s <= filled()" [name]="s <= filled() ? 'star-filled' : 'star'" />
        }
      </span>
      <span>
        {{ value() | number: '1.0-1' }}/5
        @if (count() !== null) {
          <span class="muted">({{ count() }} {{ count() === 1 ? 'rating' : 'ratings' }})</span>
        }
      </span>
    } @else {
      <span class="muted">Not rated yet</span>
    }
  `,
  styles: `
    :host { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
    .stars { display: inline-flex; gap: 2px; color: var(--color-muted); }
    .stars .on { color: var(--color-star); }

    .interactive { gap: var(--space-1); }
    .interactive button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: var(--tap);
      min-height: var(--tap);
      padding: 0;
      font-size: 2rem;
      color: var(--color-muted);
      background: none;
      border: none;
      cursor: pointer;
      transition: transform var(--transition), color var(--transition);
    }
    .interactive button.on { color: var(--color-star); }
    .interactive button:hover:not(:disabled) { transform: scale(1.15); }
    .interactive button:disabled { cursor: wait; opacity: 0.6; }
  `,
})
export class StarRating {
  /** Average (display) or the user's own rating (interactive); null = no rating. */
  readonly value = input<number | null>(null);
  /** Number of ratings, shown after the value in display mode. */
  readonly count = input<number | null>(null);
  readonly interactive = input(false);
  readonly disabled = input(false);
  readonly rate = output<number>();

  protected readonly stars = [1, 2, 3, 4, 5];
  protected readonly filled = computed(() => Math.round(this.value() ?? 0));
}
