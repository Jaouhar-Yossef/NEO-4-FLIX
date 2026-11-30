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
});
