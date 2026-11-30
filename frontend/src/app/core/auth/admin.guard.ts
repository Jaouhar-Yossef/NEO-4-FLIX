import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { TokenService } from './token.service';

// UI only: hides admin pages from non-admins. The real check is the gateway (403 on movie writes).
export const adminGuard: CanActivateFn = () => {
  if (inject(TokenService).isAdmin()) return true;
  return inject(Router).createUrlTree(['/']);
};
