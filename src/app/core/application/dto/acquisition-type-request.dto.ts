export interface CreateAcquisitionTypeRequest {
  name: string;
  description?: string;
  affectsInventory?: boolean;
  companyOid?: string;
}

export interface UpdateAcquisitionTypeRequest {
  name?: string;
  description?: string;
  isActive?: boolean;
  affectsInventory?: boolean;
  companyOid?: string;
}
