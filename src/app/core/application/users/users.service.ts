import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { HTTP_PORT } from '../ports/http.port';
import { ApiResponse } from '../ports/api-response.interface';
import { createUser, User } from '../../domain/models/user.model';
import { DomainError } from '../../domain/errors/domain-error';
import { Result } from '../../domain/result';
import { mapUsers } from './user.mapper';
import { UserRequest } from '../dto/user-request.dto';
import { ChangePasswordRequest } from '../dto/change-password-request.dto';
import { USERS_URL } from '../../config/api-routes.constants';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

/**
 * Use cases for the users catalog.
 */
@Injectable({
  providedIn: 'root'
})
export class UsersService {
  private readonly http = inject(HTTP_PORT);
  private readonly apiUrl = USERS_URL;

  /**
   * Retrieves all active users with their related role resolved.
   *
   * <p>The company scope is optional and only takes effect for sessions that
   * carry no company claim (a root user). For every other session the backend
   * ignores the parameter and scopes the query to the session company, so the
   * value is omitted rather than sent empty.</p>
   *
   * @param companyOid Owning company, or undefined to use the session company.
   * @returns Observable with API response containing all users.
   */
  getUsers(companyOid?: string): Observable<ApiResponse<User[]>> {
    return this.http
      .get<ApiResponse<unknown>>(this.apiUrl, {
        params: { [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid }
      })
      .pipe(map((response) => this.withMappedData(response, mapUsers(response.data))));
  }

  /**
   * Retrieves the users that can be picked as the contact of a company.
   *
   * The read is not company scoped: the contact may belong to any company and
   * a company created now has no users yet, so a root session receives every
   * active user. It must not be used to list the users of a company.
   *
   * @returns Observable with API response containing the candidate users.
   */
  getContactCandidates(): Observable<ApiResponse<User[]>> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/${GENERAL_CONSTANTS.HTTP.SEGMENTS.CONTACTS}`)
      .pipe(map((response) => this.withMappedData(response, mapUsers(response.data))));
  }

  /**
   * Retrieves the profile of the authenticated user.
   *
   * The profile is resolved by the backend from the session token, so the
   * request carries no user identifier.
   *
   * @returns Observable with API response containing the current user.
   */
  getCurrentUser(): Observable<ApiResponse<User>> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/${GENERAL_CONSTANTS.HTTP.SEGMENTS.ME}`)
      .pipe(map((response) => this.withMappedData(response, createUser(response.data))));
  }

  /**
   * Changes the password of the authenticated user.
   *
   * The current password is sent so the backend can verify it before storing
   * the new hash.
   *
   * @param request Change password request.
   * @returns Observable with the API response of the change.
   */
  changePassword(request: ChangePasswordRequest): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(
      `${this.apiUrl}/${GENERAL_CONSTANTS.HTTP.SEGMENTS.ME}/${GENERAL_CONSTANTS.HTTP.SEGMENTS.PASSWORD}`,
      request
    );
  }

  /**
   * Creates a new user.
   *
   * The session token is attached to the request by the authentication
   * interceptor so the backend can record the creating user.
   *
   * @param request Create user request.
   * @returns Observable with API response containing the created user.
   */
  createUser(request: UserRequest): Observable<ApiResponse<User>> {
    return this.http.post<ApiResponse<unknown>>(this.apiUrl, request).pipe(
      map((response) => this.withMappedData(response, createUser(response.data)))
    );
  }

  /**
   * Updates an existing user.
   *
   * @param id User identifier.
   * @param request Update user request.
   * @returns Observable with API response containing the updated user.
   */
  updateUser(id: string, request: Partial<UserRequest>): Observable<ApiResponse<User>> {
    return this.http.put<ApiResponse<unknown>>(`${this.apiUrl}/${id}`, request).pipe(
      map((response) => this.withMappedData(response, createUser(response.data)))
    );
  }

  /**
   * Deletes an existing user.
   *
   * The endpoint only needs the user identifier, which travels in the URL, so
   * no request body is sent and no data payload is returned.
   *
   * @param id User identifier.
   * @returns Observable with the API response of the deletion.
   */
  deleteUser(id: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`${this.apiUrl}/${id}`);
  }

  /**
   * Replaces the raw transport `data` with its validated domain value.
   *
   * Fail-fast: a contract violation is rethrown through the observable error
   * channel, so callers never receive unvalidated transport data.
   *
   * @param response Raw API response.
   * @param mapped Result of mapping {@link ApiResponse.data}.
   * @returns API response whose `data` is the domain value.
   */
  private withMappedData<T>(
    response: ApiResponse<unknown>,
    mapped: Result<T, readonly DomainError[]>
  ): ApiResponse<T> {
    if (!mapped.ok) {
      throw mapped.error;
    }

    return { ...response, data: mapped.value };
  }
}
