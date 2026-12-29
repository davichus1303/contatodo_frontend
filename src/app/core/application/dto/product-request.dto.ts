/**
 * Quantity of a product assigned to a branch on create or update requests.
 */
export interface ProductBranchRequest {
  branchOid: string;
  quantity: number;
}

/**
 * View model emitted by the product form.
 */
export interface ProductFormPayload {
  name: string;
  description: string;
  unitOfMeasures: string[];
  packSize?: number;
  stock: number;
  code?: string;
  barcode?: string;
  realCost: number;
  unitRealCost: number;
  unitPublicCost: number;
  urlPhoto?: string;
  isActive?: boolean;
  userOid?: string;
  branches?: ProductBranchRequest[];
}

export interface ProductCreatePayload extends ProductFormPayload {
  companyOid?: string;
}

export interface ProductUpdatePayload extends ProductFormPayload {}
