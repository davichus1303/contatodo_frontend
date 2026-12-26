import { Product } from '../../domain/models/product.model';

/**
 * Query parameters accepted by the paginated products endpoint.
 */
export interface ProductPageQuery {
  companyOid?: string;
  name?: string;
  sortBy?: 'name' | 'price' | 'stock';
  sortDirection?: 'asc' | 'desc';
  page: number;
  size: number;
}

/**
 * One page of products plus the pagination metadata returned by the backend.
 */
export interface ProductPage {
  content: Product[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
