import { Component, input } from '@angular/core';

export type IconName = 'share' | 'check' | 'bookmark' | 'bookmark-filled' | 'trash' | 'menu'
  | 'close'
  | 'star'
  | 'star-filled';

const STAR = 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z';

/**
 * Small inline SVG icons (own paths, no icon library: no new dependency, and the CSP blocks
 * icon fonts from a CDN). Decorative only: the button around it carries the text or aria-label.
 * svg: prefixes keep the SVG namespace inside the @switch blocks.
 */
@Component({
  selector: 'app-icon',
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      @switch (name()) {
        @case ('share') {
          <svg:path d="M12 3v12" />
          <svg:path d="M7 8l5-5 5 5" />
          <svg:path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
        }
        @case ('check') {
          <svg:path d="M5 12l5 5 9-10" />
        }
        @case ('bookmark') {
          <svg:path d="M6 3h12v18l-6-4-6 4z" />
        }
        @case ('bookmark-filled') {
          <svg:path d="M6 3h12v18l-6-4-6 4z" fill="currentColor" />
        }
        @case ('trash') {
          <svg:path d="M4 7h16" />
          <svg:path d="M9 7V4h6v3" />
          <svg:path d="M6 7l1 13h10l1-13" />
          <svg:path d="M10 11v6M14 11v6" />
        }
        @case ('menu') {
          <svg:path d="M4 6h16M4 12h16M4 18h16" />
        }
        @case ('close') {
          <svg:path d="M6 6l12 12M18 6L6 18" />
        }
        @case ('star') {
          <svg:path [attr.d]="star" />
        }
        @case ('star-filled') {
          <svg:path [attr.d]="star" fill="currentColor" />
        }
      }
    </svg>
  `,
  styles: `
    :host { display: inline-flex; flex-shrink: 0; }
    svg { width: 1.1em; height: 1.1em; }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly star = STAR;
}
