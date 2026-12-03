import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, RouterStateSnapshot } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../auth/auth.service';

/**
 * Guard that prevents navigation away from the profile while the authenticated
 * user still needs to complete the first-login password change.
 */
@Injectable({
  providedIn: 'root'
})
export class FirstLoginGuard implements CanActivate {

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  /**
   * Determines if a route can be activated.
   *
   * @param route Activated route snapshot.
   * @param state Router state snapshot.
   * @returns True when navigation is allowed, false when redirected to profile.
   */
  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean> | boolean {
    if (this.authService.isFirstLogin()) {
      this.router.navigate(['/profile']);
      return false;
    }

    return true;
  }
}
