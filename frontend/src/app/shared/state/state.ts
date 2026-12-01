import { Component, input } from '@angular/core';

export type StateKind = 'loading' | 'empty' | 'error';

/**
 * Loading / empty / error block, the same on every page.
 * - loading: skeleton cards (no layout jump when the grid arrives) + "Loading…" for screen readers.
 * - empty and error: the message, then the projected content (a link or a Clear button).
 * One <ng-content> outside the @switch: Angular projects content once, not per branch.
 */
@Component({
  selector: 'app-state',
  template: `
    @switch (kind()) {
      @case ('loading') {
        <div role="status">
          <span class="visually-hidden">Loading…</span>
          <ul class="grid" aria-hidden="true">
            @for (i of skeletons; track i) {
              <li class="skeleton"></li>
            }
          </ul>
        </div>
      }
      @case ('error') {
        <p class="alert" role="alert">{{ message() }}</p>
      }
      @case ('empty') {
        <p class="empty">{{ message() }}</p>
      }
    }
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host { display: block; }
    .skeleton {
      aspect-ratio: 2 / 3.6;
      border-radius: var(--radius-lg);
      background: linear-gradient(90deg, var(--color-surface) 0%, var(--color-surface-2) 50%, var(--color-surface) 100%);
      background-size: 200% 100%;
      animation: shimmer 1.4s linear infinite; /* off under prefers-reduced-motion (styles.css) */
    }
    @keyframes shimmer { to { background-position: -200% 0; } }

    .alert {
      margin: 0;
      padding: var(--space-3) var(--space-4);
      color: var(--color-danger);
      background: var(--color-surface);
      border-left: 4px solid var(--color-danger);
      border-radius: var(--radius);
    }
    .empty { margin: 0; font-size: var(--fs-lg); color: var(--color-muted); }
    .empty, .alert { max-width: 60ch; }

    .actions { margin-top: var(--space-3); }
    .actions:empty { display: none; }
  `,
})
export class State {
  readonly kind = input.required<StateKind>();
  /** Text for empty and error; unused while loading. */
  readonly message = input('');

  protected readonly skeletons = [1, 2, 3, 4, 5, 6];
}
