/**
 * Transport shape of one product line sent to the product transfer endpoints.
 *
 * The backend resolves authoritative names from its catalogs, but the optional
 * snapshots are included so a transfer can be displayed without extra lookups.
 */
export interface ProductTransferItemRequest {
  productOid: string;
  productName: string;
  quantity: number;
  unitOfMeasureOid: string;
  unitName: string;
  originBranchOid: string;
  originBranchName: string;
  destinationBranchOid: string;
  destinationBranchName: string;
}

/**
 * Request payload accepted by `POST /product-transfer`.
 */
export interface CreateProductTransferRequest {
  companyOid?: string;
  products: ProductTransferItemRequest[];
}

/**
 * Request payload accepted by `PUT /product-transfer/{productTransferOid}`.
 *
 * The supplied product list replaces the stored lines completely.
 */
export interface UpdateProductTransferRequest {
  products: ProductTransferItemRequest[];
}
