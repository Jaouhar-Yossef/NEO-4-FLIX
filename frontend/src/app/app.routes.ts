import { Routes } from '@angular/router';
import { adminGuard } from './core/auth/admin.guard';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  // Public
  { path: 'login', loadComponent: () => import('./pages/login/login').then((m) => m.Login) },
  {
    path: 'register',
    loadComponent: () => import('./pages/register/register').then((m) => m.Register),
  },

  // Logged in only
  {
    path: '',
    canActivateChild: [authGuard],
    children: [
      { path: '', loadComponent: () => import('./pages/home/home').then((m) => m.Home) },
      {
        path: 'movies/:id',
        loadComponent: () =>
          import('./pages/movie-details/movie-details').then((m) => m.MovieDetails),
      },
      {
        path: 'my-ratings',
        loadComponent: () => import('./pages/my-ratings/my-ratings').then((m) => m.MyRatings),
      },
      {
        path: 'recommendations',
        loadComponent: () =>
          import('./pages/recommendations/recommendations').then((m) => m.Recommendations),
      },
      {
        path: 'watchlist',
        loadComponent: () => import('./pages/watchlist/watchlist').then((m) => m.Watchlist),
      },
      {
        path: 'account',
        loadComponent: () => import('./pages/account/account').then((m) => m.Account),
      },
      {
        path: 'account/2fa',
        loadComponent: () =>
          import('./pages/two-factor-setup/two-factor-setup').then((m) => m.TwoFactorSetup),
      },

      // Admin only (UI check; the gateway enforces ADMIN on movie writes)
      {
        path: 'admin/movies/new',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/movie-form/movie-form').then((m) => m.MovieForm),
      },
      {
        path: 'admin/movies/:id/edit',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/movie-form/movie-form').then((m) => m.MovieForm),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];
