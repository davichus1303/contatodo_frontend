import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { HTTP_PORT, HttpPortOptions } from '../ports/http.port';
import { ApiResponse } from '../ports/api-response.interface';
import { createProductTransfer, ProductTransfer } from '../../domain/models/product-transfer.model';
import { DomainError } from '../../domain/errors/domain-error';
import { Result } from '../../domain/result';
import { mapProductTransferPage } from './product-transfer.mapper';
import { ProductTransferPage, ProductTransferPageQuery } from '../dto/product-transfer-page.dto';
import {
  CreateProductTransferRequest,
  UpdateProductTransferRequest
} from '../dto/product-transfer-request.dto';
import { PRODUCT_TRANSFERS_URL } from '../../config/api-routes.constants';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { PRODUCT_TRANSFERS_CONSTANTS } from '@shared/constants/product-transfers.constants';
import { formatDateISO } from '@shared/utils/format.utils';

/**
 * Use cases for product transfers (create, paginated list, detail, update, delete).
 *
 * <p>Every read and write is scoped to a company. A session already tied to a
 * company resolves it on the backend, so the query parameter is only sent when
 * a company was explicitly selected (root sessions).</p>
 */
@Injectable({
  providedIn: 'root'
})
export class ProductTransfersService {
  private readonly http = inject(HTTP_PORT);
  private readonly apiUrl = PRODUCT_TRANSFERS_URL;

  /**
   * Creates a product transfer and moves the stock of every line.
   *
   * @param request Creation request with the owning company and the product lines.
   * @returns Observable with the API response containing the created transfer.
   */
  createTransfer(request: CreateProductTransferRequest): Observable<ApiResponse<ProductTransfer>> {
    return this.http.post<ApiResponse<unknown>>(this.apiUrl, request).pipe(
      map((response) => this.withMappedData(response, createProductTransfer(response.data)))
    );
  }

  /**
   * Retrieves one cursor page of non-deleted product transfers.
   *
   * @param query Page query with date range, company, cursor, direction and page size.
   * @returns Observable with the API response containing the requested page.
   */
  getTransfersPage(query: ProductTransferPageQuery): Observable<ApiResponse<ProductTransferPage>> {
    const params = {
      ...this.companyParams(query.companyOid),
      [GENERAL_CONSTANTS.HTTP.PARAMS.START_DATE]: formatDateISO(query.startDate),
      [GENERAL_CONSTANTS.HTTP.PARAMS.END_DATE]: formatDateISO(query.endDate),
      [GENERAL_CONSTANTS.HTTP.PARAMS.SORT_BY]: PRODUCT_TRANSFERS_CONSTANTS.SORT.BY,
      [GENERAL_CONSTANTS.HTTP.PARAMS.SORT_DIRECTION]: PRODUCT_TRANSFERS_CONSTANTS.SORT.DIRECTION,
      [GENERAL_CONSTANTS.HTTP.PARAMS.CURSOR]: query.cursor,
      [GENERAL_CONSTANTS.HTTP.PARAMS.DIRECTION]: query.direction,
      [GENERAL_CONSTANTS.HTTP.PARAMS.SIZE]: String(query.size)
    };

    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/page`, { params })
      .pipe(map((response) => this.withMappedData(response, mapProductTransferPage(response.data))));
  }

  /**
   * Retrieves one non-deleted product transfer by identifier.
   *
   * @param productTransferOid Transfer identifier.
   * @param companyOid Company identifier, or undefined for a session-scoped read.
   * @returns Observable with the API response containing the transfer.
   */
  getTransferById(
    productTransferOid: string,
    companyOid?: string
  ): Observable<ApiResponse<ProductTransfer>> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/${productTransferOid}`, this.companyOptions(companyOid))
      .pipe(map((response) => this.withMappedData(response, createProductTransfer(response.data))));
  }

  /**
   * Replaces the lines of an existing transfer, reverting removed stock movements.
   *
   * @param productTransferOid Transfer identifier.
   * @param request Update request with the replacement product lines.
   * @param companyOid Company identifier, or undefined for a session-scoped write.
   * @returns Observable with the API response containing the updated transfer.
   */
  updateTransfer(
    productTransferOid: string,
    request: UpdateProductTransferRequest,
    companyOid?: string
  ): Observable<ApiResponse<ProductTransfer>> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.apiUrl}/${productTransferOid}`, request, this.companyOptions(companyOid))
      .pipe(map((response) => this.withMappedData(response, createProductTransfer(response.data))));
  }

  /**
   * Logically deletes a transfer and reverts its stock movements.
   *
   * @param productTransferOid Transfer identifier.
   * @param companyOid Company identifier, or undefined for a session-scoped write.
   * @returns Observable with the API acknowledgement.
   */
  deleteTransfer(productTransferOid: string, companyOid?: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(
      `${this.apiUrl}/${productTransferOid}`,
      this.companyOptions(companyOid)
    );
  }

  /**
   * Builds the optional company query parameter as a params record.
   *
   * @param companyOid Company identifier, or undefined for a scoped request.
   * @returns Params record containing the company only when present.
   */
  private companyParams(companyOid?: string): Record<string, string | undefined> {
    return { [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid };
  }

  /**
   * Builds the request options for a company-scoped call.
   *
   * @param companyOid Company identifier, or undefined for a scoped request.
   * @returns Request options with the company parameter when present.
   */
  private companyOptions(companyOid?: string): HttpPortOptions {
    return companyOid ? { params: this.companyParams(companyOid) } : {};
  }

  /**
   * Replaces the raw transport `data` with its validated domain value.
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
