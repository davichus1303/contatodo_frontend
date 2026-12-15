/** Command payload for creating a payment method. */
export interface CreatePaymentMethodRequest {
  name: string;
  description?: string;
  companyOid?: string;
}

/** Command payload for updating a payment method. */
export interface UpdatePaymentMethodRequest {
  name?: string;
  description?: string;
  companyOid?: string;
  isActive?: boolean;
}
