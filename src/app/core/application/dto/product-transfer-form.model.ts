import { Product } from '../../domain/models/product.model';

/**
 * Product line assembled on the product transfer form.
 */
export interface ProductTransferLineDraft {
  readonly product: Product;
  readonly quantity: number;
  readonly unitOfMeasureOid: string;
  readonly unitOfMeasureName: string;
  readonly originBranchOid: string;
  readonly originBranchName: string;
  readonly destinationBranchOid: string;
  readonly destinationBranchName: string;
}

/**
 * Raw form state emitted by the product transfer form before mapping.
 *
 * Keeping the view model in the application layer lets the container delegate
 * transport shaping to the request mapper instead of building payloads in the
 * component.
 */
export interface ProductTransferFormModel {
  readonly companyOid?: string;
  readonly lines: readonly ProductTransferLineDraft[];
}
