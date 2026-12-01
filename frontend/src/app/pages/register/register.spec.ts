import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { Register } from './register';

describe('Register', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Register],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function render() {
    const fixture = TestBed.createComponent(Register);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const rules = (el: HTMLElement) => [...el.querySelectorAll<HTMLLIElement>('#password-rules li')];

  it('shows the password rules before typing, none in red, linked to the input', async () => {
    const { el } = await render();

    expect(rules(el).length).toBe(6);
    expect(rules(el).some((li) => li.classList.contains('bad'))).toBe(false);
    expect(rules(el)[0].textContent).toContain('To do:');
    expect(el.querySelector('input[formcontrolname="password"]')!.getAttribute('aria-describedby')).toBe(
      'password-rules',
    );
  });

  it('marks each rule done or to do as the user types (text, not only color)', async () => {
    const { fixture, el } = await render();
    const input = el.querySelector<HTMLInputElement>('input[formcontrolname="password"]')!;
    input.value = 'abcdefgh';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const byText = (label: string) => rules(el).find((li) => li.textContent?.includes(label))!;
    expect(byText('At least 8 characters').textContent).toContain('Done:');
    expect(byText('At least 8 characters').classList).toContain('ok');
    expect(byText('An uppercase letter').textContent).toContain('To do:');
    expect(byText('An uppercase letter').classList).toContain('bad');
  });

  it('links the email error to its input and sends nothing', async () => {
    const { fixture, el } = await render();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const email = el.querySelector('input[formcontrolname="email"]')!;
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(email.getAttribute('aria-describedby')).toBe('email-error');
    expect(el.querySelector('#email-error')?.textContent).toContain('Enter a valid email.');
    backend.expectNone('/api/auth/register');
  });
});
