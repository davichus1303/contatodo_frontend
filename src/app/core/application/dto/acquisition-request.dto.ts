import { ProductBranchRequest } from './product-request.dto';

/**
 * Request DTO for creating an acquisition.
 */
export interface CreateAcquisitionRequest {
  acquisitionTypeOid: string;
  productName?: string;
  description?: string;
  /** Manufacturer barcode of the product; persisted on creation and updated on existing products. */
  barcode?: string;
  /** Units declared by a brand-new product or backfilled into an existing product that declares none. */
  unitOfMeasures?: string[];
  /** Unit used to register the acquisition. Required by the backend. */
  unitOfMeasure?: string;
  /** Explicit acquisition unit identifier; mirrors {@link unitOfMeasure}. */
  unitOfMeasureOid?: string;
  /** Base units contained in one pack, only for brand-new products acquired by pack. */
  packSize?: number;
  quantity?: number;
  realCost: number;
  unitPublicCost?: number;
  supplierOid?: string;
  supplierName?: string;
  invoiceNumber?: string;
  observations?: string;
  companyOid?: string;
  /** Branch distribution of the acquired quantity; only for inventory-affecting acquisitions. */
  branches?: ProductBranchRequest[];
}
