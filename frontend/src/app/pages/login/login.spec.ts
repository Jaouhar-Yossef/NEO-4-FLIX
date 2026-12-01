import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';

import { TokenService } from '../../core/auth/token.service';
import { Login } from './login';

describe('Login', () => {
  let backend: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => backend.verify());

  async function render() {
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function type(el: HTMLElement, name: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(`input[formcontrolname="${name}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  it('shows field errors linked to their inputs and sends nothing', async () => {
    const { fixture, el } = await render();

    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const email = el.querySelector('input[formcontrolname="email"]')!;
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(email.getAttribute('aria-describedby')).toBe('email-error');
    expect(el.querySelector('#email-error')?.textContent).toContain('Enter a valid email.');
    expect(el.querySelector('#password-error')?.textContent).toContain('Enter your password.');
    expect(el.querySelector('form')!.hasAttribute('novalidate')).toBe(true);
    backend.expectNone('/api/auth/login');
  });

  it('asks for the 2FA code, then stores the token and goes home', async () => {
    const { fixture, el } = await render();
    type(el, 'email', 'alice@example.com');
    type(el, 'password', 'placeholder-pass');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    backend.expectOne({ method: 'POST', url: '/api/auth/login' }).flush({ tempToken: 'temp' });
    await fixture.whenStable();

    const code = el.querySelector('input[formcontrolname="code"]')!;
    expect(code.getAttribute('aria-describedby')).toBe('code-help');
    expect(code.getAttribute('autocomplete')).toBe('one-time-code');

    type(el, 'code', '123456');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = backend.expectOne({ method: 'POST', url: '/api/auth/2fa/verify' });
    expect(req.request.body).toEqual({ tempToken: 'temp', code: '123456' });
    req.flush({ token: 'jwt' });

    expect(TestBed.inject(TokenService).get()).toBe('jwt');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('shows the server error in an alert', async () => {
    const { fixture, el } = await render();
    type(el, 'email', 'alice@example.com');
    type(el, 'password', 'wrong');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    backend
      .expectOne('/api/auth/login')
      .flush({ status: 401, title: 'Unauthorized', detail: 'Invalid email or password' }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();

    expect(el.querySelector('.alert[role="alert"]')?.textContent).toContain('Invalid email or password');
  });
});
