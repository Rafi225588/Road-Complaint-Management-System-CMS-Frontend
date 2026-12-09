import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';

export const officerTypeGuard = (allowedTypes: string[]): CanActivateFn => {
  return () => {
    const router = inject(Router);
    const savedUser = sessionStorage.getItem('user');

    if (!savedUser) {
      return router.createUrlTree(['/login']);
    }

    const user = JSON.parse(savedUser);

    if (user.roleName === 'OFFICER' && allowedTypes.includes(user.officerType)) {
      return true;
    }

    return router.createUrlTree(['/dashboard']);
  };
};
