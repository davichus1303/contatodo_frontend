import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { Router } from '@angular/router';
import { HTTP_PORT } from '../application/ports/http.port';
import { STORAGE_PORT } from '../application/ports/storage.port';
import { ApiResponse } from '../application/ports/api-response.interface';
import { LoginResponse } from '../application/dto/login-response.dto';
import { BASE_URL } from '../config/api-routes.constants';
import { decodeJwtPayload } from './jwt-utils';
import { parseJwtClaims } from './jwt-claims.model';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

/**
 * Application service managing the user session: login, logout and
 * authentication state.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HTTP_PORT);
  private readonly storage = inject(STORAGE_PORT);
  private readonly router = inject(Router);

  private isAuthenticatedSubject = new BehaviorSubject<boolean>(false);
  public isAuthenticated$ = this.isAuthenticatedSubject.asObservable();

  constructor() {
    this.checkAuthStatus();
  }

  /**
   * Logs in a user with email and password.
   *
   * On success the token and user information are persisted and the
   * authentication state becomes true.
   *
   * @param email User email.
   * @param password User password.
   * @returns Observable with login response.
   */
  login(email: string, password: string): Observable<ApiResponse<LoginResponse>> {
    return this.http.post<ApiResponse<LoginResponse>>(`${BASE_URL}/login`, { email, password }).pipe(
      tap((response: ApiResponse<LoginResponse>) => {
        if (response.status === 200 && response.data?.token) {
          this.removeFirstLoginCompleted();
          this.setToken(response.data.token);
          this.setUserInfo(response.data.user);
          this.isAuthenticatedSubject.next(true);
        }
      })
    );
  }

  /**
   * Logs out the current user, clears stored session data and redirects to
   * the login page.
   */
  logout(): void {
    this.removeToken();
    this.removeUserInfo();
    this.removeFirstLoginCompleted();
    this.isAuthenticatedSubject.next(false);
    this.router.navigate(['/login']);
  }

  /**
   * Returns the current authentication token.
   *
   * @returns JWT token or null.
   */
  getToken(): string | null {
    return this.storage.getItem(GENERAL_CONSTANTS.STORAGE.AUTH_TOKEN);
  }

  /**
   * Returns the current user information.
   *
   * @returns User information or null.
   */
  getUserInfo(): LoginResponse['user'] | null {
    const userInfo = this.storage.getItem(GENERAL_CONSTANTS.STORAGE.USER_INFO);
    if (!userInfo) {
      return null;
    }
    try {
      return JSON.parse(userInfo) as LoginResponse['user'];
    } catch {
      return null;
    }
  }

  /**
   * Checks if the user is authenticated.
   *
   * @returns True if authenticated, false otherwise.
   */
  isAuthenticated(): boolean {
    return this.isAuthenticatedSubject.value;
  }

  /**
   * Returns the branch identifier carried by the session token.
   *
   * The backend only emits the claim when the authenticated user has a branch
   * assigned, so a missing or invalid token resolves to `null`.
   *
   * @returns Branch identifier from the JWT, or null when the session has none.
   */
  getBranchOid(): string | null {
    const token = this.getToken();
    if (!token) {
      return null;
    }
    try {
      const claims = parseJwtClaims(decodeJwtPayload(token));
      return claims.ok ? claims.value.branchOid ?? null : null;
    } catch {
      return null;
    }
  }

  /**
   * Checks whether the authenticated user must complete the first-login
   * password change flow.
   *
   * The flag is read from the JWT claim. A local completion marker is used so
   * the user is unblocked immediately after changing the password, even before
   * a new token is issued.
   *
   * @returns True when the user must change the password before using the app.
   */
  isFirstLogin(): boolean {
    if (!this.isAuthenticated()) {
      return false;
    }
    if (this.storage.getItem(GENERAL_CONSTANTS.STORAGE.FIRST_LOGIN_COMPLETED) === 'true') {
      return false;
    }
    const token = this.getToken();
    if (!token) {
      return false;
    }
    try {
      const claims = parseJwtClaims(decodeJwtPayload(token));
      return claims.ok ? claims.value.isFirstLogin === true : false;
    } catch {
      return false;
    }
  }

  /**
   * Marks the first-login flow as completed for the current session.
   */
  completeFirstLogin(): void {
    this.storage.setItem(GENERAL_CONSTANTS.STORAGE.FIRST_LOGIN_COMPLETED, 'true');
  }

  /**
   * Stores the JWT token.
   *
   * @param token JWT token.
   */
  private setToken(token: string): void {
    this.storage.setItem(GENERAL_CONSTANTS.STORAGE.AUTH_TOKEN, token);
  }

  /**
   * Removes the stored JWT token.
   */
  private removeToken(): void {
    this.storage.removeItem(GENERAL_CONSTANTS.STORAGE.AUTH_TOKEN);
  }

  /**
   * Stores user information as JSON.
   *
   * @param user User information.
   */
  private setUserInfo(user: LoginResponse['user']): void {
    this.storage.setItem(GENERAL_CONSTANTS.STORAGE.USER_INFO, JSON.stringify(user));
  }

  /**
   * Removes stored user information.
   */
  private removeUserInfo(): void {
    this.storage.removeItem(GENERAL_CONSTANTS.STORAGE.USER_INFO);
  }

  /**
   * Removes the local first-login completion marker.
   */
  private removeFirstLoginCompleted(): void {
    this.storage.removeItem(GENERAL_CONSTANTS.STORAGE.FIRST_LOGIN_COMPLETED);
  }

  /**
   * Restores the authentication state from the persisted token.
   */
  private checkAuthStatus(): void {
    const token = this.getToken();
    this.isAuthenticatedSubject.next(!!token);
  }
}
