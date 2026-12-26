import { ProductBranchRequest } from './product-request.dto';

/**
 * Request DTO for creating an acquisition.
 */
export interface CreateAcquisitionRequest {
  acquisitionTypeOid: string;
  productName?: string;
  description?: string;
  barcode?: string;
  unitOfMeasures?: string[];
  unitOfMeasure?: string;
  unitOfMeasureOid?: string;
  packSize?: number;
  quantity?: number;
  realCost: number;
  unitPublicCost?: number;
  supplierOid?: string;
  supplierName?: string;
  invoiceNumber?: string;
  observations?: string;
  companyOid?: string;
  branches?: ProductBranchRequest[];
}
