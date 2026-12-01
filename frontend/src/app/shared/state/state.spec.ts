import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { State, StateKind } from './state';

@Component({
  imports: [State],
  template: `
    <app-state [kind]="kind" [message]="message">
      @if (withAction) {
        <a href="/">Browse movies</a>
      }
    </app-state>
  `,
})
class Host {
  kind: StateKind = 'loading';
  message = '';
  withAction = false;
}

describe('State', () => {
  async function render(change: Partial<Host>): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Host);
    Object.assign(fixture.componentInstance, change);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('loading: status with "Loading…" for screen readers and hidden skeletons', async () => {
    const el = await render({ kind: 'loading' });
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Loading…');
    expect(el.querySelector('.grid')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelectorAll('.skeleton').length).toBeGreaterThan(0);
  });

  it('error: message in an alert', async () => {
    const el = await render({ kind: 'error', message: 'Could not load the movies.' });
    expect(el.querySelector('[role="alert"]')?.textContent).toBe('Could not load the movies.');
  });

  it('empty: message and the projected action', async () => {
    const el = await render({ kind: 'empty', message: 'Your watchlist is empty.', withAction: true });
    expect(el.querySelector('.empty')?.textContent).toBe('Your watchlist is empty.');
    expect(el.querySelector('.actions a')?.textContent).toBe('Browse movies');
  });
});
