import { Acquisition } from '../../domain/models/acquisition.model';

/**
 * Navigation direction accepted by the cursor-paginated endpoints.
 */
export type CursorDirection = 'next' | 'previous';

/**
 * Query parameters accepted by the paginated acquisitions endpoint.
 *
 * Navigation is keyset based: {@link cursor} is the opaque boundary sent back
 * by a previous response and {@link direction} selects whether the page moves
 * forward or backward. Both are absent for the first page.
 */
export interface AcquisitionPageQuery {
  companyOid?: string;
  startDate?: Date;
  endDate?: Date;
  cursor?: string;
  direction?: CursorDirection;
  size: number;
}

/**
 * One cursor page of acquisitions plus the navigation metadata returned by the backend.
 */
export interface AcquisitionPage {
  content: Acquisition[];
  size: number;
  hasNext: boolean;
  hasPrevious: boolean;
  nextCursor: string | null;
  previousCursor: string | null;
}
