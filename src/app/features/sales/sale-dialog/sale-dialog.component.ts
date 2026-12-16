import { ChangeDetectionStrategy, Component, DestroyRef, Inject, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { MatDialogRef, MatDialogModule, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SalesService } from '@core/application/sales/sales.service';
import { DealsService } from '@core/application/deals/deals.service';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { Product, ProductUnitOfMeasureDetail } from '@core/domain/models/product.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { Deal } from '@core/domain/models/deal.model';
import { CreateSaleRequest } from '@core/application/dto/create-sale-request.dto';
import { UnitOfMeasureSelectComponent } from '@shared/components/unit-of-measure-select/unit-of-measure-select.component';
import { SALES_CONSTANTS } from '@shared/constants/sales.constants';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { formatCurrency as formatCurrencyUtil } from '@shared/utils/format.utils';
import { calculateProfit as calculateProfitUtil } from '../sales.utils';
import { I18nService } from '@core/i18n/i18n.service';

/**
 * Converts a quantity expressed in the selected unit into base units.
 *
 * <p>Pack units multiply the quantity by the product pack size; every other
 * unit is already expressed in base units. Non-positive quantities collapse to
 * zero so the derived cost never becomes negative.</p>
 *
 * @param quantity Quantity in the selected unit.
 * @param unit Selected unit of measure, or null while the catalog loads.
 * @param packSize Base units per pack, or null when the product has none.
 * @returns Quantity in base units.
 */
function toBaseQuantity(
  quantity: number,
  unit: UnitOfMeasure | null,
  packSize: number | null
): number {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return 0;
  }

  if (unit?.isPack === true && packSize !== null) {
    return quantity * packSize;
  }

  return quantity;
}

/**
 * Maximum quantity that can be sold in the selected unit.
 *
 * <p>Stock is stored in base units, so a pack unit can only sell as many packs
 * as fit entirely in the available stock.</p>
 *
 * @param stock Available stock in base units.
 * @param unit Selected unit of measure, or null while the catalog loads.
 * @param packSize Base units per pack, or null when the product has none.
 * @returns Maximum sellable quantity in the selected unit.
 */
function maxSellableQuantity(
  stock: number,
  unit: UnitOfMeasure | null,
  packSize: number | null
): number {
  const available = Number.isFinite(stock) && stock > 0 ? stock : 0;

  if (unit?.isPack === true && packSize !== null) {
    return Math.floor(available / packSize);
  }

  return available;
}

/**
 * Cross-field validator mirroring the backend profit invariant.
 *
 * The backend rejects a sale whose total price does not strictly exceed the
 * total cost with a `SaleWithoutProfitException` (HTTP 400), so the rule is
 * enforced here to keep an impossible sale from ever leaving the browser.
 *
 * Incomplete input is left to the per-control `required`/`min` validators: the
 * rule only judges a fully filled, positive form.
 *
 * @param product Product being sold, source of the unit real cost.
 * @param baseQuantity Resolves the sold quantity in base units.
 * @returns Group validator flagging a non-profitable price.
 */
function saleMustGenerateProfit(
  product: Product,
  baseQuantity: (control: AbstractControl) => number
): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const quantity = Number(control.get('quantity')?.value ?? 0);
    const totalSalePrice = Number(control.get('totalSalePrice')?.value ?? 0);
    const unitRealCost = Number(product.unitRealCost ?? 0);

    if (quantity <= 0 || totalSalePrice <= 0) {
      return null;
    }

    return totalSalePrice > unitRealCost * baseQuantity(control) ? null : { saleWithoutProfit: true };
  };
}

/**
 * Validator that keeps the sold quantity within available stock.
 *
 * <p>It lives on the quantity control so the form field can surface the error
 * and the message stays visible when the selected unit changes.</p>
 *
 * @param maxQuantity Resolves the maximum sellable quantity in the selected unit.
 * @returns Control validator flagging an over-stock sale.
 */
function saleQuantityWithinStock(maxQuantity: () => number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const quantity = Number(control.value ?? 0);

    if (quantity <= 0) {
      return null;
    }

    return quantity <= maxQuantity() ? null : { insufficientStock: true };
  };
}

/**
 * Data handed to the dialog by the sales page.
 *
 * <p>The company identifier is present only when a root session picked a
 * company explicitly; a session-scoped sale leaves it `null` so the backend
 * uses its own company claim.</p>
 */
export interface SaleDialogData {
  readonly product: Product;
  readonly companyOid: string | null;
}

/**
 * Dialog component for creating a sale.
 *
 * <p>The unit of measure is preselected from the units associated with the
 * selected product, so the selector only offers units the product actually
 * declares. The full active catalog is offered only when the product has no
 * associated units, in which case no unit is preselected. When several units
 * are available the first non-pack unit is selected by default, matching how
 * the backend stores stock in base units.</p>
 */
@Component({
  selector: 'app-sale-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    UnitOfMeasureSelectComponent
  ],
  templateUrl: './sale-dialog.component.html',
  styleUrls: ['./sale-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SaleDialogComponent {
  saleForm: FormGroup;
  readonly isLoading = signal<boolean>(false);
  readonly units = signal<readonly UnitOfMeasure[]>([]);
  readonly selectedUnitOid = signal<string | null>(null);
  readonly quantityValue = signal<number>(GENERAL_CONSTANTS.NUMBERS.ONE);
  readonly totalSalePriceValue = signal<number>(0);
  readonly offer = signal<Deal | null>(null);
  readonly offerEnabled = signal<boolean>(false);
  readonly i18nService = inject(I18nService);

  /** Active units indexed by identifier. */
  readonly catalogUnitsById = computed<ReadonlyMap<string, UnitOfMeasure>>(
    () => new Map(this.units().map(unit => [unit.id, unit] as const))
  );

  /**
   * Units associated with the selected product.
   *
   * <p>The product identifiers are the source of truth; the details joined
   * into the product provide the name and pack flag, and the active catalog
   * fills any field the details do not carry.</p>
   */
  readonly productUnits = computed<readonly UnitOfMeasure[]>(() => {
    const details = this.data.product.unitOfMeasureDetails ?? [];
    const declared = this.data.product.unitOfMeasures ?? [];
    const oids = declared.length > 0 ? declared : details.map(detail => detail.oid);

    if (oids.length === 0) {
      return [];
    }

    const detailsById = new Map(details.map(detail => [detail.oid, detail] as const));
    const units = oids
      .map(oid => {
        const detail = detailsById.get(oid);

        if (detail) {
          return this.unitFromDetail(detail);
        }

        return this.catalogUnitsById().get(oid);
      })
      .filter((unit): unit is UnitOfMeasure => unit !== undefined);

    return this.sortUnits(units);
  });

  /** Whether the selected product has associated units of measure. */
  readonly hasProductUnits = computed(() => this.productUnits().length > 0);

  /**
   * Units offered by the selector.
   *
   * <p>The units associated with the product are offered; the full active
   * catalog is offered only when the product has no associated units. When a
   * product offer exists, its unit of measure is included so the offer can be
   * applied even if it is not part of the product's declared units.</p>
   */
  readonly availableUnits = computed<readonly UnitOfMeasure[]>(() => {
    const base = this.hasProductUnits() ? this.productUnits() : this.sortedActiveUnits();
    const offer = this.offer();
    if (!offer?.unitOfMeasureOid) {
      return base;
    }
    if (base.some(unit => unit.id === offer.unitOfMeasureOid)) {
      return base;
    }
    const offerUnit = this.resolveUnitByOid(offer.unitOfMeasureOid);
    return offerUnit ? this.sortUnits([...base, offerUnit]) : base;
  });

  /**
   * Units indexed by identifier.
   *
   * <p>Includes the units resolved from the product details even when they are
   * no longer part of the active catalog, so the selected unit keeps its pack
   * flag and cost calculations.</p>
   */
  readonly unitsById = computed<ReadonlyMap<string, UnitOfMeasure>>(() => {
    const indexed = new Map(this.catalogUnitsById());

    for (const unit of this.availableUnits()) {
      indexed.set(unit.id, unit);
    }

    return indexed;
  });

  /** Unit currently selected to register the sale. */
  readonly selectedUnit = computed<UnitOfMeasure | null>(() => {
    const oid = this.selectedUnitOid();
    return oid ? this.unitsById().get(oid) ?? null : null;
  });

  /** Whether the sale is registered in a pack unit. */
  readonly isPackSelected = computed(() => this.selectedUnit()?.isPack === true);

  /** Pack size stored in the product, when it is a positive integer. */
  readonly effectivePackSize = computed<number | null>(() => {
    const packSize = this.data.product.packSize;
    return typeof packSize === 'number' && Number.isInteger(packSize) && packSize > 0
      ? packSize
      : null;
  });

  /** Sold quantity expressed in base units. */
  readonly baseQuantity = computed<number>(
    () => toBaseQuantity(this.quantityValue(), this.selectedUnit(), this.effectivePackSize())
  );

  /** Maximum quantity that can be sold in the selected unit. */
  readonly maxQuantity = computed<number>(
    () => maxSellableQuantity(this.data.product.stock, this.selectedUnit(), this.effectivePackSize())
  );

  /** Total cost of the sale, calculated over base units. */
  readonly totalCost = computed<number>(() => this.data.product.unitRealCost * this.baseQuantity());

  /** Gross profit of the sale. */
  readonly profit = computed<number>(
    () => calculateProfitUtil(this.totalSalePriceValue(), this.totalCost())
  );

  constructor(
    private dialogRef: MatDialogRef<SaleDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: SaleDialogData,
    private fb: FormBuilder,
    private salesService: SalesService,
    private dealsService: DealsService,
    private unitOfMeasureCatalog: UnitOfMeasureCatalogService,
    private notifications: NotificationService,
    private destroyRef: DestroyRef
  ) {
    this.saleForm = this.fb.group({
      unitOfMeasureOid: [null, [Validators.required]],
      offerCount: [GENERAL_CONSTANTS.NUMBERS.ONE, [Validators.required, Validators.min(GENERAL_CONSTANTS.NUMBERS.ONE)]],
      quantity: [GENERAL_CONSTANTS.NUMBERS.ONE, [Validators.required, Validators.min(GENERAL_CONSTANTS.NUMBERS.ONE)]],
      totalSalePrice: [GENERAL_CONSTANTS.EMPTY, [Validators.required, Validators.min(0)]],
      notes: [GENERAL_CONSTANTS.EMPTY]
    });

    this.saleForm.setValidators([
      saleMustGenerateProfit(this.data.product, control => this.baseQuantityFor(control))
    ]);

    const quantityControl = this.saleForm.get('quantity');
    quantityControl?.addValidators(saleQuantityWithinStock(() => this.maxQuantityForForm()));
    this.saleForm.updateValueAndValidity({ emitEvent: false });
    quantityControl?.updateValueAndValidity({ emitEvent: false });

    this.saleForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        this.quantityValue.set(Number(value.quantity ?? 0));
        this.totalSalePriceValue.set(Number(value.totalSalePrice ?? 0));
        this.selectedUnitOid.set(
          typeof value.unitOfMeasureOid === 'string' && value.unitOfMeasureOid.length > 0
            ? value.unitOfMeasureOid
            : null
        );
        quantityControl?.updateValueAndValidity({ emitEvent: false });
      });

    this.saleForm.get('offerCount')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.offerEnabled() && this.offer()) {
          this.updateOfferDerivedValues();
        }
      });

    this.saleForm.get('offerCount')?.disable({ emitEvent: false });

    this.loadUnits();
    this.loadOffer();
  }

  /**
   * Loads the active offers for the selected product and keeps the highest
   * tier, which carries the best per-product price.
   */
  private loadOffer(): void {
    this.dealsService.getOffersByProduct(this.data.product.id, this.data.companyOid ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const offers = response.data ?? [];
          const best = offers.reduce<Deal | null>(
            (current, offer) => (current === null || offer.quantity > current.quantity ? offer : current),
            null
          );
          this.offer.set(best);
        },
        error: () => {
          this.offer.set(null);
        }
      });
  }

  /**
   * Handles toggling the offer mode on or off.
   *
   * @param enabled Whether the offer should be applied.
   */
  onOfferToggle(enabled: boolean): void {
    const offer = this.offer();
    if (enabled && offer) {
      this.offerEnabled.set(true);
      this.applyOffer(offer);
      return;
    }

    this.offerEnabled.set(false);
    this.clearOffer();
  }

  /**
   * Applies the active offer values and locks quantity and price.
   *
   * @param offer Active offer to apply.
   */
  private applyOffer(offer: Deal): void {
    this.saleForm.patchValue({
      unitOfMeasureOid: offer.unitOfMeasureOid,
      offerCount: GENERAL_CONSTANTS.NUMBERS.ONE
    }, { emitEvent: false });
    this.saleForm.get('unitOfMeasureOid')?.disable({ emitEvent: false });
    this.saleForm.get('quantity')?.disable({ emitEvent: false });
    this.saleForm.get('totalSalePrice')?.disable({ emitEvent: false });
    this.saleForm.get('offerCount')?.enable({ emitEvent: false });
    this.selectedUnitOid.set(offer.unitOfMeasureOid);
    this.updateOfferDerivedValues();
  }

  /**
   * Updates quantity and total price from the active offer and offer count.
   */
  private updateOfferDerivedValues(): void {
    const offer = this.offer();
    if (!offer) {
      return;
    }

    const rawCount = Number(this.saleForm.get('offerCount')?.value ?? GENERAL_CONSTANTS.NUMBERS.ONE);
    const count = Number.isFinite(rawCount) && rawCount > 0 ? rawCount : GENERAL_CONSTANTS.NUMBERS.ONE;
    const quantity = offer.quantity * count;
    const totalSalePrice = offer.price * count;

    this.saleForm.patchValue({ quantity, totalSalePrice }, { emitEvent: false });
    this.quantityValue.set(Number(quantity ?? 0));
    this.totalSalePriceValue.set(Number(totalSalePrice ?? 0));
    this.saleForm.get('quantity')?.updateValueAndValidity({ emitEvent: false });
    this.saleForm.updateValueAndValidity({ emitEvent: false });
  }

  /**
   * Restores the form to its initial state after deactivating the offer.
   */
  private clearOffer(): void {
    this.saleForm.get('unitOfMeasureOid')?.enable({ emitEvent: false });
    this.saleForm.get('quantity')?.enable({ emitEvent: false });
    this.saleForm.get('totalSalePrice')?.enable({ emitEvent: false });
    this.saleForm.get('offerCount')?.disable({ emitEvent: false });

    const initialUnitOid = this.getInitialUnitOid();
    this.saleForm.patchValue({
      unitOfMeasureOid: initialUnitOid,
      quantity: GENERAL_CONSTANTS.NUMBERS.ONE,
      totalSalePrice: GENERAL_CONSTANTS.EMPTY,
      offerCount: GENERAL_CONSTANTS.NUMBERS.ONE
    }, { emitEvent: false });

    this.selectedUnitOid.set(initialUnitOid);
    this.quantityValue.set(GENERAL_CONSTANTS.NUMBERS.ONE);
    this.totalSalePriceValue.set(0);

    this.saleForm.get('quantity')?.updateValueAndValidity({ emitEvent: false });
    this.saleForm.updateValueAndValidity({ emitEvent: false });
  }

  /**
   * Resolves the initial unit of measure selected when opening the dialog.
   *
   * @returns Preferred unit identifier, or null when none is preselected.
   */
  private getInitialUnitOid(): string | null {
    const available = this.availableUnits();

    if (!this.hasProductUnits()) {
      return available.find(unit => unit.isDefault)?.id ?? null;
    }

    const preferred = available.find(unit => !unit.isPack) ?? available[0] ?? null;
    return preferred?.id ?? null;
  }

  /**
   * Resolves a unit of measure by identifier from the active catalog or the
   * product's declared details.
   *
   * @param oid Unit identifier.
   * @returns Matching unit, or undefined when it cannot be resolved.
   */
  private resolveUnitByOid(oid: string): UnitOfMeasure | undefined {
    const catalogUnit = this.catalogUnitsById().get(oid);
    if (catalogUnit) {
      return catalogUnit;
    }

    const detail = (this.data.product.unitOfMeasureDetails ?? []).find((item) => item.oid === oid);
    return detail ? this.unitFromDetail(detail) : undefined;
  }

  /**
   * Loads the active units of measure of the sale company.
   */
  private loadUnits(): void {
    this.unitOfMeasureCatalog.getActiveUnits(this.data.companyOid ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (units: UnitOfMeasure[]) => {
          this.units.set(units);
          this.applyDefaultUnit();
        },
        error: () => {
          this.units.set([]);
          this.notifications.error(SALES_CONSTANTS.MESSAGES.ERROR_LOADING_UNITS);
          this.applyDefaultUnit();
        }
      });
  }

  /**
   * Preselects the unit of measure used by the sale.
   *
   * <p>The first non-pack unit associated with the product is preferred because
   * stock is stored in base units; when every associated unit is a pack, the
   * first one is selected. When the product has no associated units, the
   * company default unit is preselected instead.</p>
   */
  private applyDefaultUnit(): void {
    if (this.offerEnabled()) {
      return;
    }

    const control = this.saleForm.get('unitOfMeasureOid');
    const available = this.availableUnits();
    const current = control?.value;

    if (typeof current === 'string' && available.some(unit => unit.id === current)) {
      return;
    }

    const preferred = this.hasProductUnits()
      ? available.find(unit => !unit.isPack) ?? available[0] ?? null
      : available.find(unit => unit.isDefault) ?? null;
    control?.setValue(preferred?.id ?? null);
  }

  /**
   * Resolves the sold quantity in base units from the current form state.
   *
   * @param control Form group being validated.
   * @returns Quantity in base units.
   */
  private baseQuantityFor(control: AbstractControl): number {
    const quantity = Number(control.get('quantity')?.value ?? 0);
    return toBaseQuantity(quantity, this.selectedUnitFor(control), this.effectivePackSize());
  }

  /**
   * Resolves the maximum sellable quantity from the current form state.
   *
   * @returns Maximum quantity in the selected unit.
   */
  private maxQuantityForForm(): number {
    const oid = this.saleForm.get('unitOfMeasureOid')?.value;
    const unit = typeof oid === 'string' ? this.unitsById().get(oid) ?? null : null;
    return maxSellableQuantity(this.data.product.stock, unit, this.effectivePackSize());
  }

  /**
   * Resolves the unit selected in the form group.
   *
   * @param control Form group being validated.
   * @returns Selected unit, or null when it is not set or not in the catalog.
   */
  private selectedUnitFor(control: AbstractControl): UnitOfMeasure | null {
    const oid = control.get('unitOfMeasureOid')?.value;
    return typeof oid === 'string' ? this.unitsById().get(oid) ?? null : null;
  }

  /**
   * Builds a unit of measure from the detail joined into the product.
   *
   * <p>The product detail is authoritative for the identity, name and pack
   * flag; the active catalog enriches the remaining presentation fields when
   * the unit is still part of it.</p>
   *
   * @param detail Unit detail joined into the product.
   * @returns Unit of measure offered by the selector.
   */
  private unitFromDetail(detail: ProductUnitOfMeasureDetail): UnitOfMeasure {
    const catalogUnit = this.catalogUnitsById().get(detail.oid);

    return {
      id: detail.oid,
      name: detail.name,
      abrev: catalogUnit?.abrev ?? '',
      isActive: catalogUnit?.isActive ?? true,
      isDeleted: catalogUnit?.isDeleted ?? false,
      isDivisible: catalogUnit?.isDivisible ?? false,
      isPack: detail.isPack ?? catalogUnit?.isPack ?? false,
      isDefault: catalogUnit?.isDefault ?? false,
      companyOid: catalogUnit?.companyOid,
      createdDate: catalogUnit?.createdDate,
      updatedDate: catalogUnit?.updatedDate
    };
  }

  /**
   * Active units sorted by name for a stable presentation.
   *
   * @returns Sorted copy of the active units.
   */
  private sortedActiveUnits(): readonly UnitOfMeasure[] {
    return this.sortUnits(this.units());
  }

  /**
   * Sorts units by name.
   *
   * @param units Units to sort.
   * @returns Sorted copy.
   */
  private sortUnits(units: readonly UnitOfMeasure[]): readonly UnitOfMeasure[] {
    return [...units].sort((first, second) => first.name.localeCompare(second.name));
  }

  /**
   * Closes the dialog without saving.
   */
  onCancel(): void {
    this.dialogRef.close();
  }

  /**
   * Saves the sale.
   */
  onSave(): void {
    if (this.saleForm.invalid) {
      this.saleForm.markAllAsTouched();
      return;
    }

    const unitOid = this.saleForm.get('unitOfMeasureOid')?.value;

    this.isLoading.set(true);

    const request: CreateSaleRequest = {
      products: [
        {
          productOid: this.data.product.id,
          quantity: this.saleForm.get('quantity')?.value,
          unitOfMeasureOid: unitOid,
          partialPrice: this.saleForm.get('totalSalePrice')?.value
        }
      ],
      notes: this.saleForm.get('notes')?.value,
      companyOid: this.data.companyOid ?? undefined
    };

    this.salesService.createSale(request).subscribe({
      next: (response) => {
        this.isLoading.set(false);
        this.notifications.success(SALES_CONSTANTS.MESSAGES.SALE_CREATED_SUCCESSFULLY);
        this.dialogRef.close(true);
      },
      error: (error: unknown) => {
        this.isLoading.set(false);
        this.notifications.error(extractApiErrorMessage(error, SALES_CONSTANTS.MESSAGES.ERROR_CREATING_SALE));
      }
    });
  }

  /**
   * Formats a number as currency.
   *
   * @param value Number to format.
   * @returns Formatted currency string.
   */
  formatCurrency(value: number): string {
    return formatCurrencyUtil(value);
  }

  /**
   * Returns the profit color class.
   *
   * @returns CSS class name.
   */
  getProfitColorClass(): string {
    return this.profit() > 0 ? 'profit-positive' : 'profit-negative';
  }
}
