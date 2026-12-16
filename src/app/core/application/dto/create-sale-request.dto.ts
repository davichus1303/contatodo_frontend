/**
 * Product line included when creating a sale.
 */
export interface CreateSaleProductRequest {
  productOid: string;
  quantity: number;
  unitOfMeasureOid: string;
  partialPrice: number;
}

/**
 * Payment method line included when creating a sale.
 */
export interface CreateSalePaymentMethodRequest {
  oid: string;
  name: string;
  amount: number;
}

/**
 * DTO for creating a sale.
 */
export interface CreateSaleRequest {
  products: CreateSaleProductRequest[];
  notes?: string;
  companyOid?: string;
  branchOid?: string;
  paymentMethods?: CreateSalePaymentMethodRequest[];
}
