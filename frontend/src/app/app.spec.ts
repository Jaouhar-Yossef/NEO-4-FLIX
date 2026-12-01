import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { TokenService } from './core/auth/token.service';

describe('App', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({ imports: [App], providers: [provideRouter([])] }).compileComponents();
  });

  it('shows login and register links when logged out', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Log in');
    expect(text).toContain('Register');
  });

  it('shows the app links when logged in, without "Shared with me"', async () => {
    // The UI shares by link only (plan §3d), so there is no shared-with-me page.
    // Unsigned test token: TokenService only reads exp from the payload.
    const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
    TestBed.inject(TokenService).set(`header.${payload}.signature`);
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('nav a')].map((a) =>
      a.textContent?.trim(),
    );
    expect(links).toEqual(['Movies', 'Recommendations', 'My ratings', 'Watchlist', 'Account']);
  });

  it('credits TMDB for the posters in the footer', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const footer = (fixture.nativeElement as HTMLElement).querySelector('footer')!;

    expect(footer.textContent).toContain('This product uses the TMDB API but is not endorsed or certified by TMDB.');
    expect(footer.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('opens and closes the mobile menu with the button', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const toggle = el.querySelector<HTMLButtonElement>('.menu-toggle')!;

    expect(toggle.getAttribute('aria-controls')).toBe('main-nav');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('#main-nav')?.classList).toContain('open');

    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes the menu on Escape and gives focus back to the button', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el); // focus() needs the element in the document
    const toggle = el.querySelector<HTMLButtonElement>('.menu-toggle')!;
    // jsdom ignores media queries, so the desktop "display: none" applies and a hidden
    // element can't take focus. Show it, as below 900px.
    toggle.style.display = 'inline-flex';

    toggle.click();
    await fixture.whenStable();
    el.querySelector('nav a')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
    el.remove();
  });

  it('skip link focuses main without changing the URL', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
    const before = location.href;

    el.querySelector<HTMLAnchorElement>('.skip-link')!.click();

    expect(document.activeElement?.id).toBe('main');
    expect(location.href).toBe(before);
    el.remove();
  });
});
