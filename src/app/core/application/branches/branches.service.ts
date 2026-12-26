import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { HTTP_PORT } from '../ports/http.port';
import { ApiResponse } from '../ports/api-response.interface';
import { Branch, createBranch } from '../../domain/models/branch.model';
import { DomainError } from '../../domain/errors/domain-error';
import { Result } from '../../domain/result';
import { mapBranches } from './branch.mapper';
import { BRANCHES_URL } from '../../config/api-routes.constants';
import { CreateBranchRequest, UpdateBranchRequest } from '../dto/branch-request.dto';

/**
 * Use cases for branches (active and non-deleted reads, create, update, soft delete).
 *
 * <p>Every read and write is scoped to a company. A session already tied to a
 * company resolves it on the backend, so the query parameter is only sent when
 * a company was explicitly selected (root sessions).</p>
 */
@Injectable({
  providedIn: 'root'
})
export class BranchesService {
  private readonly http = inject(HTTP_PORT);
  private readonly apiUrl = BRANCHES_URL;

  /**
   * Retrieves every non-deleted branch of the resolved company, regardless of
   * its active flag.
   *
   * @param companyOid Company identifier, or undefined for a session-scoped read.
   * @returns Observable with API response containing the branches.
   */
  getBranches(companyOid?: string): Observable<ApiResponse<Branch[]>> {
    return this.http.get<ApiResponse<unknown>>(this.apiUrl, this.companyOptions(companyOid)).pipe(
      map((response) => this.withMappedData(response, mapBranches(response.data)))
    );
  }

  /**
   * Retrieves the active, non-deleted branches of the resolved company.
   *
   * <p>The backend restricts the query, so callers can populate selection
   * controls without applying any state filter of their own.</p>
   *
   * @param companyOid Company identifier, or undefined for a session-scoped read.
   * @returns Observable with API response containing the selectable branches.
   */
  getActiveBranches(companyOid?: string): Observable<ApiResponse<Branch[]>> {
    return this.http.get<ApiResponse<unknown>>(`${this.apiUrl}/active`, this.companyOptions(companyOid)).pipe(
      map((response) => this.withMappedData(response, mapBranches(response.data)))
    );
  }

  /**
   * Creates a new branch for the resolved company.
   *
   * @param payload Creation request data.
   * @returns Observable with API response containing the created branch.
   */
  createBranch(payload: CreateBranchRequest): Observable<ApiResponse<Branch>> {
    return this.http.post<ApiResponse<unknown>>(this.apiUrl, payload).pipe(
      map((response) => this.withMappedData(response, createBranch(response.data)))
    );
  }

  /**
   * Updates an existing branch.
   *
   * @param id Branch identifier.
   * @param payload Update request data.
   * @param companyOid Company identifier, or undefined for a session-scoped update.
   * @returns Observable with API response containing the updated branch.
   */
  updateBranch(
    id: string,
    payload: UpdateBranchRequest,
    companyOid?: string
  ): Observable<ApiResponse<Branch>> {
    return this.http.put<ApiResponse<unknown>>(`${this.apiUrl}/${id}`, payload, this.companyOptions(companyOid)).pipe(
      map((response) => this.withMappedData(response, createBranch(response.data)))
    );
  }

  /**
   * Soft-deletes a branch. The backend answers without a record, so the
   * response payload is not mapped.
   *
   * @param id Branch identifier.
   * @param companyOid Company identifier, or undefined for a session-scoped delete.
   * @returns Observable with the API acknowledgement.
   */
  deleteBranch(id: string, companyOid?: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`${this.apiUrl}/${id}`, this.companyOptions(companyOid));
  }

  /**
   * Builds the optional company query parameter.
   *
   * @param companyOid Company identifier, or undefined for a session-scoped request.
   * @returns Request options with the company parameter when present.
   */
  private companyOptions(companyOid?: string): { params?: { companyOid: string } } {
    return companyOid ? { params: { companyOid } } : {};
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
