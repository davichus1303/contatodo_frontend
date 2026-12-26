import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { HTTP_PORT } from '../ports/http.port';
import { ApiResponse } from '../ports/api-response.interface';
import { AcquisitionType, createAcquisitionType } from '../../domain/models/acquisition-type.model';
import { DomainError } from '../../domain/errors/domain-error';
import { Result } from '../../domain/result';
import { mapAcquisitionTypes } from './acquisition-type.mapper';
import { ACQUISITION_TYPES_URL } from '../../config/api-routes.constants';
import { CreateAcquisitionTypeRequest, UpdateAcquisitionTypeRequest } from '../dto/acquisition-type-request.dto';

/**
 * Use cases for acquisition types.
 */
@Injectable({
  providedIn: 'root'
})
export class AcquisitionTypeService {
  private readonly http = inject(HTTP_PORT);
  private readonly apiUrl = ACQUISITION_TYPES_URL;

  /**
   * Retrieves the active acquisition types visible to a company.
   *
   * @param companyOid Company identifier, or undefined to use the session company.
   * @returns Observable with API response containing acquisition types.
   */
  getAcquisitionTypes(companyOid?: string): Observable<ApiResponse<AcquisitionType[]>> {
    return this.http.get<ApiResponse<unknown>>(this.apiUrl, this.companyOptions(companyOid)).pipe(
      map((response) => this.withMappedData(response, mapAcquisitionTypes(response.data)))
    );
  }

  /**
   * Retrieves all non-deleted acquisition types for administration.
   *
   * @param companyOid Company identifier, or undefined to use the session company.
   * @returns Observable with API response containing acquisition types.
   */
  getAllNotDeletedAcquisitionTypes(companyOid?: string): Observable<ApiResponse<AcquisitionType[]>> {
    return this.http.get<ApiResponse<unknown>>(`${this.apiUrl}/admin/all`, this.companyOptions(companyOid)).pipe(
      map((response) => this.withMappedData(response, mapAcquisitionTypes(response.data)))
    );
  }

  /**
   * Creates a new acquisition type.
   *
   * @param payload Create acquisition type request.
   * @returns Observable with API response containing the created acquisition type.
   */
  createAcquisitionType(payload: CreateAcquisitionTypeRequest): Observable<ApiResponse<AcquisitionType>> {
    return this.http.post<ApiResponse<unknown>>(this.apiUrl, payload).pipe(
      map((response) => this.withMappedData(response, createAcquisitionType(response.data)))
    );
  }

  /**
   * Updates an existing acquisition type.
   *
   * @param id Acquisition type identifier.
   * @param payload Update acquisition type request.
   * @returns Observable with API response containing the updated acquisition type.
   */
  updateAcquisitionType(
    id: string,
    payload: UpdateAcquisitionTypeRequest
  ): Observable<ApiResponse<AcquisitionType>> {
    return this.http.put<ApiResponse<unknown>>(`${this.apiUrl}/${id}`, payload).pipe(
      map((response) => this.withMappedData(response, createAcquisitionType(response.data)))
    );
  }

  /**
   * Logically deletes an acquisition type.
   *
   * @param id Acquisition type identifier.
   * @param companyOid Company identifier, or undefined to use the session company.
   * @returns Observable with API response containing the deleted acquisition type.
   */
  deleteAcquisitionType(id: string, companyOid?: string): Observable<ApiResponse<AcquisitionType>> {
    return this.http.delete<ApiResponse<unknown>>(`${this.apiUrl}/${id}`, this.companyOptions(companyOid)).pipe(
      map((response) => this.withMappedData(response, createAcquisitionType(response.data)))
    );
  }

  /**
   * Builds the optional company query parameter.
   *
   * @param companyOid Company identifier, or undefined for a session-scoped read.
   * @returns Request options with the company parameter when present.
   */
  private companyOptions(companyOid?: string): { params?: { companyOid: string } } {
    return companyOid ? { params: { companyOid } } : {};
  }

  /**
   * Maps the raw payload into the domain result, preserving the API envelope.
   *
   * @param response Raw API response.
   * @param mapped Domain mapping result.
   * @returns API response with the mapped data.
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
