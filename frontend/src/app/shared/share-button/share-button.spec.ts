import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ShareButton } from './share-button';

@Component({
  imports: [ShareButton],
  template: `<app-share-button movieId="movie 001" title="The Matrix" />`,
})
class Host {}

/** jsdom origin; the id is encoded like in the API clients. */
const URL = 'http://localhost:3000/movies/movie%20001';

describe('ShareButton', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;

  /** Puts a fake navigator.share / navigator.clipboard in place (undefined = not available). */
  function stubNavigator(share?: unknown, clipboard?: unknown): void {
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
  }

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'clipboard');
    vi.useRealTimers();
  });

  const button = () => el.querySelector<HTMLButtonElement>('button.share')!;

  /** Clicks Share and waits for the share / clipboard promises and the re-render. */
  async function clickShare(): Promise<void> {
    button().click();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  it('uses navigator.share with the title and the movie link', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();
    stubNavigator(share, { writeText });

    await clickShare();

    expect(share).toHaveBeenCalledWith({ title: 'The Matrix', url: URL });
    expect(writeText).not.toHaveBeenCalled();
    expect(el.querySelector('[role="status"]')).toBeNull();
    expect(button().disabled).toBe(false);
  });

  it('locks the button while the share sheet is open', async () => {
    let close!: () => void;
    const share = vi.fn(() => new Promise<void>((resolve) => (close = resolve)));
    stubNavigator(share);

    await clickShare();
    expect(button().disabled).toBe(true);
    button().click();
    expect(share).toHaveBeenCalledTimes(1);

    close();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(button().disabled).toBe(false);
  });

  it('does nothing when the user cancels the share sheet (AbortError)', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('Share canceled', 'AbortError'));
    const writeText = vi.fn();
    stubNavigator(share, { writeText });

    await clickShare();

    expect(writeText).not.toHaveBeenCalled();
    expect(el.querySelector('[role="status"]')).toBeNull();
    expect(el.querySelector('input')).toBeNull();
  });

  it('copies the link when navigator.share is not available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator(undefined, { writeText });

    await clickShare();

    expect(writeText).toHaveBeenCalledWith(URL);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Link copied');
  });

  it('hides "Link copied" after 3 seconds', async () => {
    vi.useFakeTimers();
    stubNavigator(undefined, { writeText: vi.fn().mockResolvedValue(undefined) });

    button().click();
    await vi.advanceTimersByTimeAsync(0);
    // detectChanges, not whenStable: Angular's scheduler also runs on the faked timers.
    fixture.detectChanges();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Link copied');

    await vi.advanceTimersByTimeAsync(3000);
    fixture.detectChanges();
    expect(el.querySelector('[role="status"]')).toBeNull();
  });

  it('falls back to the clipboard when navigator.share fails for another reason', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('Not allowed', 'NotAllowedError'));
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator(share, { writeText });

    await clickShare();

    expect(writeText).toHaveBeenCalledWith(URL);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Link copied');
  });

  it('shows the link to copy by hand when share and clipboard are both unavailable', async () => {
    stubNavigator(undefined, undefined);

    await clickShare();

    expect(el.querySelector<HTMLInputElement>('.manual input')?.value).toBe(URL);
    expect(el.querySelector('[role="status"]')).toBeNull();
  });

  it('shows the link to copy by hand when the clipboard write fails', async () => {
    stubNavigator(undefined, { writeText: vi.fn().mockRejectedValue(new Error('denied')) });

    await clickShare();

    expect(el.querySelector<HTMLInputElement>('.manual input')?.value).toBe(URL);
  });
});
