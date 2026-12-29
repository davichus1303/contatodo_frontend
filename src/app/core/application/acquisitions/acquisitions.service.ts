import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { HTTP_PORT } from '../ports/http.port';
import { ApiResponse } from '../ports/api-response.interface';
import {
  Acquisition,
  AcquisitionSummary,
  createAcquisition,
  createAcquisitionSummary
} from '../../domain/models/acquisition.model';
import { DomainError } from '../../domain/errors/domain-error';
import { Result } from '../../domain/result';
import { mapAcquisitionPage, mapAcquisitions } from './acquisition.mapper';
import { CreateAcquisitionRequest } from '../dto/acquisition-request.dto';
import { AcquisitionPage, AcquisitionPageQuery } from '../dto/acquisition-page.dto';
import { ACQUISITIONS_URL } from '../../config/api-routes.constants';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

/**
 * Use cases for acquisitions (create, list by optional date range).
 */
@Injectable({
  providedIn: 'root'
})
export class AcquisitionsService {
  private readonly http = inject(HTTP_PORT);
  private readonly apiUrl = ACQUISITIONS_URL;

  /**
   * Creates a new acquisition.
   *
   * @param request Acquisition creation request.
   * @returns Observable with API response containing the created acquisition.
   */
  createAcquisition(request: CreateAcquisitionRequest): Observable<ApiResponse<Acquisition>> {
    return this.http.post<ApiResponse<unknown>>(this.apiUrl, request).pipe(
      map((response) => this.withMappedData(response, createAcquisition(response.data)))
    );
  }

  /**
   * Retrieves acquisitions for the authenticated user.
   * By default, returns today's acquisitions.
   * Supports optional date range filtering.
   *
   * <p>The company scope is optional and only takes effect for sessions that
   * carry no company claim (a root user). For every other session the backend
   * ignores the parameter and scopes the query to the session company, so the
   * value is omitted rather than sent empty.</p>
   *
   * @param startDate Optional start date.
   * @param endDate Optional end date.
   * @param companyOid Owning company, or undefined to use the session company.
   * @returns Observable with API response containing acquisitions.
   */
  getAcquisitions(startDate?: Date, endDate?: Date, companyOid?: string): Observable<ApiResponse<Acquisition[]>> {
    const hasRange = Boolean(startDate && endDate);

    return this.http
      .get<ApiResponse<unknown>>(this.apiUrl, {
        params: {
          // The endpoint reads LocalDateTime, so the bounds keep the full instant.
          ...(hasRange
            ? {
                [GENERAL_CONSTANTS.HTTP.PARAMS.START_DATE]: (startDate as Date).toISOString(),
                [GENERAL_CONSTANTS.HTTP.PARAMS.END_DATE]: (endDate as Date).toISOString()
              }
            : {}),
          [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid
        }
      })
      .pipe(map((response) => this.withMappedData(response, mapAcquisitions(response.data))));
  }

  /**
   * Retrieves one cursor page of acquisitions for an optional date range.
   *
   * <p>The same company scope and date range defaults as
   * {@link getAcquisitions} apply, but only the requested page is returned.
   * Navigation is keyset based: send back the {@code nextCursor} or
   * {@code previousCursor} of a response.</p>
   *
   * @param query Page query with the range, company, cursor and page size.
   * @returns Observable with API response containing the requested page.
   */
  getAcquisitionsPage(query: AcquisitionPageQuery): Observable<ApiResponse<AcquisitionPage>> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/page`, {
        params: {
          ...this.rangeParams(query.startDate, query.endDate),
          [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: query.companyOid,
          cursor: query.cursor,
          direction: query.direction,
          size: String(query.size)
        }
      })
      .pipe(map((response) => this.withMappedData(response, mapAcquisitionPage(response.data))));
  }

  /**
   * Retrieves the aggregated totals of the acquisitions for an optional date range.
   *
   * <p>The totals are computed by the backend over the whole range, so they
   * stay correct regardless of the visible page.</p>
   *
   * @param startDate Optional start date.
   * @param endDate Optional end date.
   * @param companyOid Owning company, or undefined to use the session company.
   * @returns Observable with API response containing the totals.
   */
  getAcquisitionsSummary(
    startDate?: Date,
    endDate?: Date,
    companyOid?: string
  ): Observable<ApiResponse<AcquisitionSummary>> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/summary`, {
        params: {
          ...this.rangeParams(startDate, endDate),
          [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid
        }
      })
      .pipe(map((response) => this.withMappedData(response, createAcquisitionSummary(response.data))));
  }

  /**
   * Builds the optional ISO date range params.
   *
   * @param startDate Optional start date.
   * @param endDate Optional end date.
   * @returns Range params when both bounds are present, otherwise empty.
   */
  private rangeParams(startDate?: Date, endDate?: Date): Record<string, string> {
    if (!startDate || !endDate) {
      return {};
    }

    return {
      [GENERAL_CONSTANTS.HTTP.PARAMS.START_DATE]: startDate.toISOString(),
      [GENERAL_CONSTANTS.HTTP.PARAMS.END_DATE]: endDate.toISOString()
    };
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
