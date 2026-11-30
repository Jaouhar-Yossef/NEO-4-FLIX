import { Injectable, signal } from '@angular/core';

const TOKEN_KEY = 'neo4flix.token';

@Injectable({ providedIn: 'root' })
export class TokenService {
  private readonly token = signal<string | null>(sessionStorage.getItem(TOKEN_KEY));

  get(): string | null {
    return this.token();
  }

  set(token: string): void {
    sessionStorage.setItem(TOKEN_KEY, token);
    this.token.set(token);
  }

  clear(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    this.token.set(null);
  }

  isLoggedIn(): boolean {
    const payload = this.payload();
    return typeof payload?.exp === 'number' && payload.exp * 1000 > Date.now();
  }

  /** UI only (show admin links, guard admin pages). The gateway checks the signed role on every write. */
  isAdmin(): boolean {
    return this.isLoggedIn() && this.payload()?.role === 'ADMIN';
  }

  /** Decoded JWT payload, not verified (the browser has no key); null if missing or malformed. */
  private payload(): { exp?: unknown; role?: unknown } | null {
    const token = this.token();
    if (!token) return null;
    try {
      return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    } catch {
      return null;
    }
  }
}