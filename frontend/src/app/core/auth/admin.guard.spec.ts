import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { adminGuard } from './admin.guard';
import { TokenService } from './token.service';

function fakeJwt(role: string): string {
  const payload = btoa(JSON.stringify({ sub: 'u1', role, exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `x.${payload}.y`;
}

describe('adminGuard', () => {
  const run = () =>
    TestBed.runInInjectionContext(() =>
      adminGuard({} as ActivatedRouteSnapshot, { url: '/admin/movies/new' } as RouterStateSnapshot),
    );

  beforeEach(() => sessionStorage.clear());

  it('lets an ADMIN through', () => {
    TestBed.inject(TokenService).set(fakeJwt('ADMIN'));
    expect(run()).toBe(true);
  });

  it('sends a USER to the home page', () => {
    TestBed.inject(TokenService).set(fakeJwt('USER'));
    expect(TestBed.inject(Router).serializeUrl(run() as UrlTree)).toBe('/');
  });

  it('sends a logged-out visitor to the home page (authGuard runs first in the app)', () => {
    expect(TestBed.inject(Router).serializeUrl(run() as UrlTree)).toBe('/');
  });
});
