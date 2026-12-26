import { CursorDirection } from './acquisition-page.dto';
import { ProductTransfer } from '../../domain/models/product-transfer.model';

/**
 * Query parameters accepted by the paginated product transfer endpoint.
 *
 * Navigation is keyset based: {@link cursor} is the opaque boundary sent back by
 * a previous response and {@link direction} selects whether the page moves
 * forward or backward. Both are absent for the first page. The creation date
 * range is resolved by the backend from {@link startDate} and {@link endDate}.
 */
export interface ProductTransferPageQuery {
  startDate: Date;
  endDate: Date;
  companyOid?: string;
  cursor?: string;
  direction?: CursorDirection;
  size: number;
}

/**
 * One cursor page of product transfers plus its navigation metadata.
 */
export interface ProductTransferPage {
  content: ProductTransfer[];
  size: number;
  hasNext: boolean;
  hasPrevious: boolean;
  nextCursor: string | null;
  previousCursor: string | null;
}
