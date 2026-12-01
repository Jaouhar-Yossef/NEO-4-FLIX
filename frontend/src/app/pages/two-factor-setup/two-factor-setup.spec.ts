import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { TwoFactorSetup } from './two-factor-setup';

// Test-only placeholder key (a widely used documentation example), not a real secret.
const URI = 'otpauth://totp/Neo4flix:alice@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Neo4flix';

describe('TwoFactorSetup', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TwoFactorSetup],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    // jsdom has no clipboard: remove the one a test added.
    delete (navigator as { clipboard?: unknown }).clipboard;
  });

  async function render() {
    const fixture = TestBed.createComponent(TwoFactorSetup);
    backend.expectOne({ method: 'POST', url: '/api/auth/2fa/setup' }).flush({ otpauthUri: URI });
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function copyButton(el: HTMLElement): HTMLButtonElement {
    return [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Copy key')!;
  }

  it('shows the key in groups of 4, as numbered steps', async () => {
    const { el } = await render();
    expect(el.querySelector('.key')?.textContent).toBe('JBSW Y3DP EHPK 3PXP');
    expect(el.querySelectorAll('ol.steps > li').length).toBe(2);
  });

  it('copies the key without spaces and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { fixture, el } = await render();

    copyButton(el).click();
    await fixture.whenStable();

    expect(writeText).toHaveBeenCalledWith('JBSWY3DPEHPK3PXP');
    expect(el.querySelector('.copy-status[role="status"]')?.textContent).toBe('Key copied.');
  });

  it('asks to copy by hand when the clipboard is not available', async () => {
    const { fixture, el } = await render();

    copyButton(el).click();
    await fixture.whenStable();

    expect(el.querySelector('.copy-status')?.textContent).toContain('copy it by hand');
  });

  it('links the code error to its input', async () => {
    const { fixture, el } = await render();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    const code = el.querySelector('input[formcontrolname="code"]')!;
    expect(code.getAttribute('aria-describedby')).toBe('code-error');
    expect(el.querySelector('#code-error')?.textContent).toContain('The code is 6 digits.');
    backend.expectNone('/api/auth/2fa/enable');
  });
});
