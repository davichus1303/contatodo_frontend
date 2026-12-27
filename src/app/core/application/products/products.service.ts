import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { HTTP_PORT } from '../ports/http.port';
import { ApiResponse } from '../ports/api-response.interface';
import { createProduct, Product } from '../../domain/models/product.model';
import { DomainError } from '../../domain/errors/domain-error';
import { Result } from '../../domain/result';
import { mapProductPage, mapProducts } from './product.mapper';
import { PRODUCTS_URL } from '../../config/api-routes.constants';
import { ProductPage, ProductPageQuery } from '../dto/product-page.dto';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { AuthService } from '../../auth/auth.service';
import { ProductCreatePayload, ProductUpdatePayload } from '../dto/product-request.dto';

/**
 * Optional filters for operational product lookups (code, barcode, name).
 */
export interface ProductLookupOptions {
  /** Exclude products whose stock is not greater than zero (used by sales). */
  readonly onlyWithStock?: boolean;
  /** Scope the stock availability check to a specific branch. */
  readonly branchOid?: string;
}

/**
 * Use cases for the product catalog (list, detail, create, update).
 */
@Injectable({
  providedIn: 'root'
})
export class ProductsService {
  private readonly http = inject(HTTP_PORT);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = PRODUCTS_URL;

  /**
   * Retrieves all products.
   *
   * <p>The company scope is optional and only takes effect for sessions that
   * carry no company claim (a root user). For every other session the backend
   * ignores the parameter and scopes the query to the session company, so the
   * value is omitted rather than sent empty.</p>
   *
   * @param companyOid Owning company, or undefined to use the session company.
   * @returns Observable with API response containing all products.
   */
  getAllProducts(companyOid?: string): Observable<ApiResponse<Product[]>> {
    return this.http
      .get<ApiResponse<unknown>>(this.apiUrl, {
        params: { [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid }
      })
      .pipe(
        map((response) => {
          return this.withMappedData(response, mapProducts(response.data));
        })
      );
  }

  /**
   * Retrieves one page of products with an optional name filter and sorting.
   *
   * <p>The company scope behaves like {@link getAllProducts}: it only takes
   * effect for sessions without a company claim, so the parameter is omitted
   * when absent.</p>
   *
   * @param query Page query with filters, sorting and pagination.
   * @returns Observable with API response containing the requested page.
   */
  getProductsPage(query: ProductPageQuery): Observable<ApiResponse<ProductPage>> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/page`, {
        params: {
          [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: query.companyOid,
          name: query.name,
          sortBy: query.sortBy,
          sortDirection: query.sortDirection,
          page: String(query.page),
          size: String(query.size)
        }
      })
      .pipe(map((response) => this.withMappedData(response, mapProductPage(response.data))));
  }

  /**
   * Checks whether the company has products without branch assignments.
   *
   * @param companyOid Owning company identifier, or undefined to use the session company.
   * @returns Observable with API response containing true when at least one product has no branches.
   */
  hasProductOutOfBranch(companyOid?: string): Observable<ApiResponse<boolean>> {
    return this.http.get<ApiResponse<boolean>>(`${this.apiUrl}/has-product-out-of-branch`, {
      params: { [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid }
    });
  }

  /**
   * Retrieves available products for the authenticated user (stock > 0).
   *
   * The user id is resolved from the current session and sent in the
   * `userOid` header expected by the backend.
   *
   * <p>The company scope is optional and only takes effect for sessions that
   * carry no company claim (a root user). For every other session the backend
   * ignores the parameter and scopes the query to the session company, so the
   * value is omitted rather than sent empty.</p>
   *
   * @param companyOid Owning company identifier, or undefined to use the session company.
   * @returns Observable with API response containing available products.
   */
  getAvailableProducts(companyOid?: string): Observable<ApiResponse<Product[]>> {
    const userOid: string = this.authService.getUserInfo()?.id ?? '';

    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/available`, {
        headers: { [GENERAL_CONSTANTS.HTTP.HEADERS.USER_OID]: userOid },
        params: { [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid }
      })
      .pipe(
        map((response) => {
          return this.withMappedData(response, mapProducts(response.data));
        })
      );
  }

  /**
   * Retrieves a product by ID.
   *
   * @param id Product ID.
   * @returns Observable with API response containing the product.
   */
  getProductById(id: string): Observable<ApiResponse<Product>> {
    return this.http.get<ApiResponse<unknown>>(`${this.apiUrl}/${id}`).pipe(
      map((response) => this.withMappedData(response, createProduct(response.data)))
    );
  }

  /**
   * Retrieves a product by barcode.
   *
   * @param barcode Manufacturer barcode.
   * @param companyOid Owning company identifier, or undefined to use the session company.
   * @param options Optional stock and branch filters; sales passes `onlyWithStock: true`.
   * @returns Observable with API response containing the product.
   */
  getProductByBarcode(
    barcode: string,
    companyOid?: string,
    options?: ProductLookupOptions
  ): Observable<ApiResponse<Product>> {
    const encoded = encodeURIComponent(barcode);
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/barcode/${encoded}`, {
        params: this.lookupParams(companyOid, options)
      })
      .pipe(map((response) => this.withMappedData(response, createProduct(response.data))));
  }

  /**
   * Retrieves a product by code.
   *
   * @param code Product code.
   * @param companyOid Owning company identifier, or undefined to use the session company.
   * @param options Optional stock and branch filters; sales passes `onlyWithStock: true`.
   * @returns Observable with API response containing the product.
   */
  getProductByCode(
    code: string,
    companyOid?: string,
    options?: ProductLookupOptions
  ): Observable<ApiResponse<Product>> {
    const encoded = encodeURIComponent(code);
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/code/${encoded}`, {
        params: this.lookupParams(companyOid, options)
      })
      .pipe(map((response) => this.withMappedData(response, createProduct(response.data))));
  }

  /**
   * Retrieves products whose name matches the given term.
   *
   * @param name Search term.
   * @param companyOid Owning company identifier, or undefined to use the session company.
   * @param limit Optional maximum number of results, omitted to return every match.
   * @param options Optional stock and branch filters; sales passes `onlyWithStock: true`.
   * @returns Observable with API response containing the matching products.
   */
  getProductsByName(
    name: string,
    companyOid?: string,
    limit?: number,
    options?: ProductLookupOptions
  ): Observable<ApiResponse<Product[]>> {
    const encoded = encodeURIComponent(name);
    return this.http
      .get<ApiResponse<unknown>>(`${this.apiUrl}/name/${encoded}`, {
        params: {
          ...this.lookupParams(companyOid, options),
          limit: limit === undefined ? undefined : String(limit)
        }
      })
      .pipe(map((response) => this.withMappedData(response, mapProducts(response.data))));
  }

  /**
   * Creates a new product.
   *
   * @param product Product to create.
   * @returns Observable with API response containing the created product.
   */
  createProduct(product: ProductCreatePayload): Observable<ApiResponse<Product>> {
    return this.http.post<ApiResponse<unknown>>(this.apiUrl, product).pipe(
      map((response) => this.withMappedData(response, createProduct(response.data)))
    );
  }

  /**
   * Updates an existing product.
   *
   * @param id Product ID.
   * @param product Product data to update.
   * @returns Observable with API response containing the updated product.
   */
  updateProduct(id: string, product: ProductUpdatePayload): Observable<ApiResponse<Product>> {
    return this.http.put<ApiResponse<unknown>>(`${this.apiUrl}/${id}`, product).pipe(
      map((response) => this.withMappedData(response, createProduct(response.data)))
    );
  }

  /**
   * Builds the query parameters shared by the operational product lookups.
   *
   * <p>Optional stock and branch filters are omitted when absent so other
   * modules keep receiving every product of the company.</p>
   *
   * @param companyOid Owning company, or undefined to use the session company.
   * @param options Optional stock and branch filters.
   * @returns Query parameters for the lookup request.
   */
  private lookupParams(
    companyOid?: string,
    options?: ProductLookupOptions
  ): { [key: string]: string | undefined } {
    return {
      [GENERAL_CONSTANTS.HTTP.PARAMS.COMPANY_OID]: companyOid,
      branchOid: options?.branchOid,
      onlyWithStock: options?.onlyWithStock ? 'true' : undefined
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
