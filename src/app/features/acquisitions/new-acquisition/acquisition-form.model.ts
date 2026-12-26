import { Product, ProductBranch } from '@core/domain/models/product.model';

/**
 * View model emitted by {@link AcquisitionFormComponent} when the user saves.
 *
 * It carries the raw form state (control values plus derived flags) so the
 * container can delegate transport-shaping to the application mapper
 * (`toCreateAcquisitionRequest`) without owning form logic.
 */
export interface AcquisitionFormModel {
  readonly acquisitionTypeOid: string | null;
  /** Raw `productSearch` control value: typed text or a selected product. */
  readonly productSearchRaw: string | Product | null;
  /** True when the typed product name does not exist in the database. */
  readonly isNewProduct: boolean;
  /** True when the selected acquisition type affects inventory. */
  readonly affectsInventory: boolean;
  /** Acquisition unit declared by a brand-new product, or used to backfill an existing product that declares none; empty otherwise. */
  readonly unitOfMeasures: readonly string[];
  /** Unit used to register the acquisition. */
  readonly unitOfMeasure: string | null;
  /** Base units contained in one pack, only for brand-new products acquired by pack. */
  readonly packSize: number | null;
  readonly quantity: number | null;
  readonly realCost: number | null;
  readonly unitPublicCost: number | null;
  readonly supplierName: string | null;
  readonly invoiceNumber: string | null;
  readonly observations: string | null;
  readonly newProductDescription: string | null;
  readonly newProductStock: number | null;
  /** Manufacturer barcode of the product; editable for new and existing products. */
  readonly barcode: string | null;
  /** Branch distribution of the acquired quantity, empty when the section does not apply. */
  readonly branches: readonly ProductBranch[];
}
