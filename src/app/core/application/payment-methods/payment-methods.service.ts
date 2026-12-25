import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { HTTP_PORT } from '../ports/http.port';
import { ApiResponse } from '../ports/api-response.interface';
import { PaymentMethod, createPaymentMethod } from '../../domain/models/payment-method.model';
import { DomainError } from '../../domain/errors/domain-error';
import { Result } from '../../domain/result';
import { mapPaymentMethods } from './payment-method.mapper';
import { ACTIVE_PAYMENT_METHODS_URL, PAYMENT_METHOD_URL, PAYMENT_METHODS_URL } from '../../config/api-routes.constants';
import { CreatePaymentMethodRequest, UpdatePaymentMethodRequest } from '../dto/payment-method-request.dto';

/**
 * Use cases for payment methods (list all non-deleted, list active for sales, create, update, soft delete).
 *
 * <p>Every read and write is scoped to a company. A session already tied to a
 * company resolves it on the backend, so the query parameter is only sent when
 * a company was explicitly selected (root sessions).</p>
 */
@Injectable({
  providedIn: 'root'
})
export class PaymentMethodsService {
  private readonly http = inject(HTTP_PORT);
  private readonly listApiUrl = PAYMENT_METHODS_URL;
  private readonly apiUrl = PAYMENT_METHOD_URL;

  /**
   * Retrieves every non-deleted payment method of the resolved company, regardless of
   * its active flag.
   *
   * @param companyOid Company identifier, or undefined for a session-scoped read.
   * @returns Observable with API response containing the payment methods.
   */
  getPaymentMethods(companyOid?: string): Observable<ApiResponse<PaymentMethod[]>> {
    return this.http.get<ApiResponse<unknown>>(this.listApiUrl, this.companyOptions(companyOid)).pipe(
      map((response) => this.withMappedData(response, mapPaymentMethods(response.data)))
    );
  }

  /**
   * Retrieves the active, non-deleted payment methods of the resolved company for sales.
   *
   * @param companyOid Company identifier, or undefined for a session-scoped read.
   * @returns Observable with API response containing the selectable payment methods.
   */
  getActivePaymentMethods(companyOid?: string): Observable<ApiResponse<PaymentMethod[]>> {
    return this.http.get<ApiResponse<unknown>>(ACTIVE_PAYMENT_METHODS_URL, this.companyOptions(companyOid)).pipe(
      map((response) => this.withMappedData(response, mapPaymentMethods(response.data)))
    );
  }

  /**
   * Creates a new payment method for the resolved company.
   *
   * @param payload Creation request data.
   * @returns Observable with API response containing the created payment method.
   */
  createPaymentMethod(payload: CreatePaymentMethodRequest): Observable<ApiResponse<PaymentMethod>> {
    return this.http.post<ApiResponse<unknown>>(this.apiUrl, payload).pipe(
      map((response) => this.withMappedData(response, createPaymentMethod(response.data)))
    );
  }

  /**
   * Updates an existing payment method.
   *
   * @param id Payment method identifier.
   * @param payload Update request data.
   * @param companyOid Company identifier, or undefined for a session-scoped update.
   * @returns Observable with API response containing the updated payment method.
   */
  updatePaymentMethod(
    id: string,
    payload: UpdatePaymentMethodRequest,
    companyOid?: string
  ): Observable<ApiResponse<PaymentMethod>> {
    return this.http.put<ApiResponse<unknown>>(`${this.apiUrl}/${id}`, payload, this.companyOptions(companyOid)).pipe(
      map((response) => this.withMappedData(response, createPaymentMethod(response.data)))
    );
  }

  /**
   * Soft-deletes a payment method. The backend answers without a record, so the
   * response payload is not mapped.
   *
   * @param id Payment method identifier.
   * @param companyOid Company identifier, or undefined for a session-scoped delete.
   * @returns Observable with the API acknowledgement.
   */
  deletePaymentMethod(id: string, companyOid?: string): Observable<ApiResponse<unknown>> {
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
