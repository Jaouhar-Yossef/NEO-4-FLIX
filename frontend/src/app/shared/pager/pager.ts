import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Previous / "Page x of y" / Next for a list whose page is in the URL (?page=, 1-based).
 * Links merge ?page= into the current query, so the filters stay.
 */
@Component({
  selector: 'app-pager',
  imports: [RouterLink],
  template: `
    <nav class="pager" aria-label="Pages">
      @if (page() > 1) {
        <a class="btn" [routerLink]="path()" [queryParams]="{ page: page() - 1 }" queryParamsHandling="merge">‹ Previous</a>
      } @else {
        <span class="btn" aria-disabled="true">‹ Previous</span>
      }
      <span>Page {{ page() }} of {{ totalPages() }}</span>
      @if (page() < totalPages()) {
        <a class="btn" [routerLink]="path()" [queryParams]="{ page: page() + 1 }" queryParamsHandling="merge">Next ›</a>
      } @else {
        <span class="btn" aria-disabled="true">Next ›</span>
      }
    </nav>
  `,
  styles: `
    .pager { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: var(--space-4); margin-top: var(--space-6); }
    .btn[aria-disabled='true'] { color: var(--color-muted); border-color: var(--color-surface-2); cursor: default; }
    .btn[aria-disabled='true']:hover { background: none; }
  `,
})
export class Pager {
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  /** Route of the list, e.g. "/" or "/recommendations". */
  readonly path = input.required<string>();
}
