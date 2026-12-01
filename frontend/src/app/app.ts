import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { TokenService } from './core/auth/token.service';
import { Icon } from './shared/icon/icon';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly tokens = inject(TokenService);
  private readonly router = inject(Router);

  /** Mobile menu (below 900px). Ignored by the CSS on wider screens. */
  protected readonly menuOpen = signal(false);
  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');

  constructor() {
    // Close the menu after every navigation, so the new page isn't hidden under it.
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuOpen.set(false));
  }

  /** Escape closes the menu and gives focus back to the button that opened it. */
  closeMenu(refocus = false): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    if (refocus) this.menuButton().nativeElement.focus();
  }

  /**
   * A plain href="#main" would resolve against <base href="/"> and reload the app on any
   * other route, so focus <main> by hand instead.
   */
  skipToMain(event: Event): void {
    event.preventDefault();
    document.getElementById('main')?.focus();
  }

  logout(): void {
    this.tokens.clear();
    this.router.navigate(['/login']);
  }
}
