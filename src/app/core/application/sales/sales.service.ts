import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { HTTP_PORT } from '../ports/http.port';
import { ApiResponse } from '../ports/api-response.interface';
import { Sale, SaleHistorySummary, createSale, createSaleHistorySummary } from '../../domain/models/sale.model';
import { DomainError } from '../../domain/errors/domain-error';
import { Result } from '../../domain/result';
import { mapSalePage, mapSales } from './sale.mapper';
import { CreateSaleRequest } from '../dto/create-sale-request.dto';
import { SalePage, SalePageQuery } from '../dto/sale-page.dto';
import { SALES_URL } from '../../config/api-routes.constants';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { formatDateISO } from '@shared/utils/format.utils';

/**
 * Use cases for sales (create, list today's sales, query by date/range).
 */
@Injectable({
  providedIn: 'root'
})
export class SalesService {
  private readonly http = inject(HTTP_PORT);
  private readonly apiUrl = SALES_URL;

  /**
   * Creates a new sale.
   *
   * @param request Sale creation request.
   * @returns Observable with API response containing the created sale.
   */
  createSale(request: CreateSaleRequest): Observable<ApiResponse<Sale>> {
    return this.http.post<ApiResponse<unknown>>(this.apiUrl, request).pipe(
      map((response) => this.withMappedData(response, createSale(response.data)))
    );
  }

  /**
   * Retrieves today's sales for the authenticated user.
   *
   * <p>The company scope is optional and only takes effect for sessions that
   * carry no company claim (a root user). For every other session the backend
   * ignores the parameter and scopes the query to the session company. When
   * {@code branchOid} is omitted the backend falls back to the token branch.</p>
   *
   * @param companyOid Owning company, or undefined to use the session company.
   * @param branchOid Branch to filter by, or undefined to use the token branch.
   * @param allBranches True to fetch all company sales regardless of branch.
   * @param withoutBranch True to fetch only sales without an assigned branch.
   * @returns Observable with API response containing today's sales.
   */
  getTodaySales(
    companyOid?: string,
    branchOid?: string,
    allBranches?: boolean,
    withoutBranch?: boolean
  ): Observable<ApiResponse<Sale[]>> {
    return this.http
      .get<ApiResponse<unknown>>(this.apiUrl, {
        params: {
          [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid,
          [GENERAL_CONSTANTS.HTTP.PARAMS.BRANCH_OID]: branchOid,
          [GENERAL_CONSTANTS.HTTP.PARAMS.ALL_BRANCHES]: this.enabledFlag(allBranches),
          [GENERAL_CONSTANTS.HTTP.PARAMS.WITHOUT_BRANCH]: this.enabledFlag(withoutBranch)
        }
      })
      .pipe(map((response) => this.withMappedData(response, mapSales(response.data))));
  }

  /**
   * Retrieves sales for the authenticated user by date range.
   *
   * <p>The company scope is optional and only takes effect for sessions that
   * carry no company claim (a root user). For every other session the backend
   * ignores the parameter and scopes the query to the session company. When
   * {@code branchOid} is omitted the backend falls back to the token branch.</p>
   *
   * @param startDate Start date.
   * @param endDate End date.
   * @param companyOid Owning company, or undefined to use the session company.
   * @param branchOid Branch to filter by, or undefined to use the token branch.
   * @param allBranches True to fetch all company sales regardless of branch.
   * @param withoutBranch True to fetch only sales without an assigned branch.
   * @returns Observable with API response containing sales for the date range.
   */
  getSalesByDateRange(
    startDate: Date,
    endDate: Date,
    companyOid?: string,
    branchOid?: string,
    allBranches?: boolean,
    withoutBranch?: boolean
  ): Observable<ApiResponse<Sale[]>> {
    const startStr = formatDateISO(startDate);
    const endStr = formatDateISO(endDate);

    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/date-range`, {
        params: {
          [GENERAL_CONSTANTS.HTTP.PARAMS.START_DATE]: startStr,
          [GENERAL_CONSTANTS.HTTP.PARAMS.END_DATE]: endStr,
          [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid,
          [GENERAL_CONSTANTS.HTTP.PARAMS.BRANCH_OID]: branchOid,
          [GENERAL_CONSTANTS.HTTP.PARAMS.ALL_BRANCHES]: this.enabledFlag(allBranches),
          [GENERAL_CONSTANTS.HTTP.PARAMS.WITHOUT_BRANCH]: this.enabledFlag(withoutBranch)
        }
      })
      .pipe(map((response) => this.withMappedData(response, mapSales(response.data))));
  }

  /**
   * Retrieves one cursor page of the sales history with an optional product filter.
   *
   * <p>The same company and date range used by {@link getSalesByDateRange} are
   * applied, but only the requested page is returned. When {@code productName}
   * is present the backend keeps only the sales containing a product whose name
   * matches the term, ignoring case. Navigation is keyset based: send back the
   * {@code nextCursor} or {@code previousCursor} of a response. The company
   * scope only takes effect for sessions without a company claim.</p>
   *
   * @param query Page query with the range, product filter, cursor and page size.
   * @returns Observable with API response containing the requested page.
   */
  getSalesHistoryPage(query: SalePageQuery): Observable<ApiResponse<SalePage>> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/date-range/page`, {
        params: {
          [GENERAL_CONSTANTS.HTTP.PARAMS.START_DATE]: formatDateISO(query.startDate),
          [GENERAL_CONSTANTS.HTTP.PARAMS.END_DATE]: formatDateISO(query.endDate),
          [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: query.companyOid,
          [GENERAL_CONSTANTS.HTTP.PARAMS.BRANCH_OID]: query.branchOid,
          [GENERAL_CONSTANTS.HTTP.PARAMS.ALL_BRANCHES]: this.enabledFlag(query.allBranches),
          [GENERAL_CONSTANTS.HTTP.PARAMS.WITHOUT_BRANCH]: this.enabledFlag(query.withoutBranch),
          [GENERAL_CONSTANTS.HTTP.PARAMS.PRODUCT_NAME]: query.productName,
          [GENERAL_CONSTANTS.HTTP.PARAMS.SORT_BY]: query.sortBy,
          [GENERAL_CONSTANTS.HTTP.PARAMS.SORT_DIRECTION]: query.sortDirection,
          [GENERAL_CONSTANTS.HTTP.PARAMS.CURSOR]: query.cursor,
          [GENERAL_CONSTANTS.HTTP.PARAMS.DIRECTION]: query.direction,
          [GENERAL_CONSTANTS.HTTP.PARAMS.SIZE]: String(query.size)
        }
      })
      .pipe(map((response) => this.withMappedData(response, mapSalePage(response.data))));
  }

  /**
   * Retrieves the aggregated summary of the history for a date range.
   *
   * <p>The backend uses the same company and date range as the history list,
   * includes the expenses of the range and computes the gross and net profit.
   * The company scope only takes effect for sessions without a company claim.
   * Sales totals filter by {@code branchOid} when sent (or the token branch);
   * expenses remain company-wide because expenses carry no branch.</p>
   *
   * @param startDate Start date.
   * @param endDate End date.
   * @param companyOid Owning company, or undefined to use the session company.
   * @param branchOid Branch to filter sales by, or undefined to use the token branch.
   * @param allBranches True to include all company sales regardless of branch.
   * @param withoutBranch True to include only sales without an assigned branch.
   * @returns Observable with API response containing the history summary.
   */
  getHistorySummary(
    startDate: Date,
    endDate: Date,
    companyOid?: string,
    branchOid?: string,
    allBranches?: boolean,
    withoutBranch?: boolean
  ): Observable<ApiResponse<SaleHistorySummary>> {
    const startStr = formatDateISO(startDate);
    const endStr = formatDateISO(endDate);

    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/history-summary`, {
        params: {
          [GENERAL_CONSTANTS.HTTP.PARAMS.START_DATE]: startStr,
          [GENERAL_CONSTANTS.HTTP.PARAMS.END_DATE]: endStr,
          [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid,
          [GENERAL_CONSTANTS.HTTP.PARAMS.BRANCH_OID]: branchOid,
          [GENERAL_CONSTANTS.HTTP.PARAMS.ALL_BRANCHES]: this.enabledFlag(allBranches),
          [GENERAL_CONSTANTS.HTTP.PARAMS.WITHOUT_BRANCH]: this.enabledFlag(withoutBranch)
        }
      })
      .pipe(map((response) => this.withMappedData(response, createSaleHistorySummary(response.data))));
  }

  /**
   * Normalizes an optional flag so only enabled flags are sent over HTTP.
   *
   * @param flag Raw flag value.
   * @returns String 'true' when enabled, undefined otherwise (omitted from query params).
   */
  private enabledFlag(flag?: boolean): string | undefined {
    return flag ? GENERAL_CONSTANTS.HTTP.VALUES.TRUE : undefined;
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
