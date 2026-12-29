export interface CreateBranchRequest {
  name: string;
  ubication?: string;
  phoneNumber?: string;
  companyOid?: string;
  transferProducts?: boolean;
}

export interface UpdateBranchRequest {
  name?: string;
  ubication?: string;
  phoneNumber?: string;
  companyOid?: string;
  isActive?: boolean;
}
