import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';

export const roleGuard = (allowedRoles: string[]): CanActivateFn => {
  return () => {
    const router = inject(Router);
    const savedUser = sessionStorage.getItem('user');

    if (!savedUser) {
      return router.createUrlTree(['/login']);
    }

    const user = JSON.parse(savedUser);

    if (allowedRoles.includes(user.roleName)) {
      return true;
    }

    return router.createUrlTree(['/dashboard']);
  };
};
