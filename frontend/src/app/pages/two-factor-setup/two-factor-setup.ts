import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthApi } from '../../core/auth/auth.api';
import { problemMessage } from '../../core/problem-detail';

@Component({
  selector: 'app-two-factor-setup',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: './two-factor-setup.css',
  templateUrl: './two-factor-setup.html',
})
export class TwoFactorSetup {
  private readonly authApi = inject(AuthApi);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly doc = inject(DOCUMENT);

  protected readonly secret = signal<string | null>(null);
  protected readonly done = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Text of the live region next to the key: empty, copied, or the manual fallback. */
  protected readonly copyMessage = signal('');

  /** "JBSWY3DPEHPK3PXP" -> "JBSW Y3DP EHPK 3PXP": easier to read and type by hand. */
  protected readonly groupedKey = computed(() => this.secret()?.match(/.{1,4}/g)?.join(' ') ?? '');

  protected readonly codeForm = this.fb.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  constructor() {
    this.authApi.setupTwoFactor().subscribe({
      next: ({ otpauthUri }) => this.secret.set(new URL(otpauthUri).searchParams.get('secret')),
      error: (err) => this.error.set(problemMessage(err, 'Could not start 2FA setup.')),
    });
  }

  /** Copies the key without spaces. clipboard is undefined outside a secure context. */
  protected async copyKey(): Promise<void> {
    const key = this.secret();
    if (!key) return;
    try {
      const clipboard = this.doc.defaultView?.navigator.clipboard;
      if (!clipboard) throw new Error('Clipboard not available');
      await clipboard.writeText(key);
      this.copyMessage.set('Key copied.');
    } catch {
      this.copyMessage.set('Could not copy: select the key and copy it by hand.');
    }
  }

  protected confirm(): void {
    if (this.codeForm.invalid) {
      this.codeForm.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.authApi.enableTwoFactor(this.codeForm.getRawValue().code).subscribe({
      next: () => this.done.set(true),
      error: (err) => {
        this.loading.set(false);
        this.error.set(problemMessage(err, 'Wrong code.'));
      },
    });
  }
}
