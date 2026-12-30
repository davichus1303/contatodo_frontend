import { Sale } from '../../domain/models/sale.model';
import { CursorDirection } from './acquisition-page.dto';

/**
 * Query parameters accepted by the paginated sales history endpoint.
 *
 * Navigation is keyset based: {@link cursor} is the opaque boundary sent back
 * by a previous response and {@link direction} selects whether the page moves
 * forward or backward. Both are absent for the first page.
 */
export interface SalePageQuery {
  companyOid?: string;
  branchOid?: string;
  allBranches?: boolean;
  withoutBranch?: boolean;
  startDate: Date;
  endDate: Date;
  productName?: string;
  sortBy?: 'date' | 'total';
  sortDirection?: 'asc' | 'desc';
  cursor?: string;
  direction?: CursorDirection;
  size: number;
}

/**
 * One cursor page of sales plus the navigation metadata returned by the backend.
 */
export interface SalePage {
  content: Sale[];
  size: number;
  hasNext: boolean;
  hasPrevious: boolean;
  nextCursor: string | null;
  previousCursor: string | null;
}
