import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Product, ProductBranch, PRODUCT_BARCODE_MAX_LENGTH } from '@core/domain/models/product.model';
import { AcquisitionType } from '@core/domain/models/acquisition-type.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { Branch } from '@core/domain/models/branch.model';
import { ACQUISITIONS_CONSTANTS } from '@shared/constants/acquisitions.constants';
import { UnitOfMeasureSelectComponent } from '@shared/components/unit-of-measure-select/unit-of-measure-select.component';
import { BranchAssignmentComponent } from '@shared/components/branch-assignment/branch-assignment.component';
import { I18nService } from '@core/i18n/i18n.service';
import { formatCurrency as formatCurrencyUtil } from '@shared/utils/format.utils';
import { AcquisitionFormModel } from './acquisition-form.model';

/**
 * Presentational acquisition form.
 *
 * Owns the reactive form state and derived validity signals only. Data and
 * saving state arrive through inputs; saving/canceling decisions are emitted
 * upward so orchestration stays in {@link NewAcquisitionComponent}.
 */
@Component({
  selector: 'app-acquisition-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatInputModule,
    MatFormFieldModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    UnitOfMeasureSelectComponent,
    BranchAssignmentComponent
  ],
  templateUrl: './acquisition-form.component.html',
  styleUrls: ['./acquisition-form.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AcquisitionFormComponent {
  private readonly fb = inject(FormBuilder);
  readonly i18nService = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  /** Available acquisition types loaded by the container. */
  readonly acquisitionTypes = input<AcquisitionType[]>([]);
  /** Name matches returned by the container's product search for the current term. */
  readonly productOptions = input<Product[]>([]);
  /** True while the container is resolving the current search term. */
  readonly isSearchingProducts = input<boolean>(false);
  /** Active units of measure of the company, used by the unit selectors. */
  readonly units = input<UnitOfMeasure[]>([]);
  /** Non-deleted branches of the company used by the branch assignment table. */
  readonly branches = input<Branch[]>([]);
  /** True while the container is submitting the acquisition. */
  readonly isSaving = input<boolean>(false);

  /** Emitted when the user requests to save a valid form. */
  readonly save = output<AcquisitionFormModel>();
  /** Emitted when the user cancels the form. */
  readonly cancel = output<void>();
  /** Emitted with the raw product search text on every keystroke. */
  readonly productSearch = output<string>();

  readonly acquisitionForm: FormGroup;
  readonly selectedProduct = signal<Product | null>(null);
  readonly productSearchValue = signal<string | Product | null>(null);
  readonly selectedAcquisitionUnitOid = signal<string | null>(null);

  // Mirrored control values driving computed costs/validity.
  readonly realCost = signal(ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);
  readonly quantity = signal(ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);
  readonly newProductStock = signal(ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);

  readonly selectedAcquisitionTypeId = signal<string | null>(null);

  readonly branchAssignments = signal<readonly ProductBranch[]>([]);
  /** Minimum quantity per branch assignment; acquisitions must distribute at least one unit. */
  readonly branchMinQuantity = ACQUISITIONS_CONSTANTS.NUMBERS.ONE;
  /**
   * Unit real cost captured from the selected product.
   *
   * <p>Editable only while an existing product is acquired through the branch
   * table; it drives the default real cost as `unit cost × branch total`.</p>
   */
  readonly manualUnitRealCost = signal<number | null>(null);

  /**
   * Active branches that can receive acquired stock.
   *
   * <p>Inactive branches are excluded because the backend rejects them, so a
   * company without active branches sees no branch section at all.</p>
   */
  readonly activeBranches = computed(() => this.branches().filter(branch => branch.isActive));

  /** Whether the branch assignment section applies to the current acquisition. */
  readonly showBranchSection = computed(
    () => this.affectsInventory() && this.activeBranches().length > 0
  );

  readonly hasBranchAssignments = computed(() => this.branchAssignments().length > 0);

  /**
   * Whether the unit real cost is a manual input instead of the derived display.
   *
   * <p>Only an existing product acquired through the branch table exposes the
   * unit real cost as editable, seeded from the product itself.</p>
   */
  readonly isUnitRealCostEditable = computed(
    () => this.showBranchSection() && this.selectedProduct() !== null && !this.isNewProduct()
  );

  /** Quantity being acquired, in the acquisition unit. */
  private readonly acquiredQuantity = computed(() =>
    this.isNewProduct()
      ? (this.newProductStock() || ACQUISITIONS_CONSTANTS.NUMBERS.ZERO)
      : (this.quantity() || ACQUISITIONS_CONSTANTS.NUMBERS.ZERO)
  );

  private readonly branchAssignmentsTotal = computed(() =>
    this.branchAssignments().reduce((sum, branch) => sum + branch.quantity, 0)
  );

  /**
   * Branch total expressed in base units.
   *
   * <p>Pack acquisitions multiply the total by the product pack size, matching
   * the backend conversion that keeps inventory in base units.</p>
   *
   * @param total Branch total in the acquisition unit.
   * @returns Total expressed in base units.
   */
  private branchBaseTotal(total: number): number {
    const packSize = this.selectedProduct()?.packSize;
    const factor = this.selectedAcquisitionUnitIsPack() && packSize ? packSize : ACQUISITIONS_CONSTANTS.NUMBERS.ONE;
    return total * factor;
  }

  /**
   * Whether the branch table satisfies the inventory rules.
   *
   * <p>When branches exist, at least one assignment is required and the
   * quantities must add up to the acquired quantity, mirroring the backend
   * invariant that keeps the branch breakdown equal to the stock delta.</p>
   */
  readonly branchAssignmentsValid = computed(() => {
    if (!this.showBranchSection()) {
      return true;
    }
    if (!this.hasBranchAssignments()) {
      return false;
    }
    return this.branchAssignmentsTotal() === this.acquiredQuantity();
  });

  readonly selectedAcquisitionType = computed(() => {
    const id = this.selectedAcquisitionTypeId();
    return this.acquisitionTypes().find(t => t.id === id) ?? null;
  });

  readonly affectsInventory = computed(() => {
    const type = this.selectedAcquisitionType();
    return type?.affectsInventory ?? false;
  });

  /** Active units indexed by identifier. */
  private readonly unitsById = computed(
    () => new Map(this.units().map(unit => [unit.id, unit] as const))
  );

  /**
   * Units offered as the acquisition unit.
   *
   * <p>An existing product only offers the units declared in its attributes;
   * when none of them resolves against the loaded catalog — or the product
   * declares none at all — the full active catalog is offered so the company
   * default unit can be preselected. A brand-new product and a non-inventory
   * acquisition always offer every active unit because the chosen
   * acquisition unit also becomes the product unit for brand-new
   * products.</p>
   */
  readonly availableAcquisitionUnits = computed<readonly UnitOfMeasure[]>(() => {
    if (!this.affectsInventory()) {
      return this.sortedActiveUnits();
    }

    const product = this.selectedProduct();
    if (product && !this.isNewProduct()) {
      const declared = product.unitOfMeasures ?? [];
      const resolved = declared
        .map(oid => this.unitsById().get(oid))
        .filter((unit): unit is UnitOfMeasure => unit !== undefined);
      return resolved.length > 0 ? resolved : this.sortedActiveUnits();
    }

    return this.sortedActiveUnits();
  });

  /** Unit currently selected to register the acquisition. */
  readonly selectedAcquisitionUnit = computed(() => {
    const oid = this.selectedAcquisitionUnitOid();
    return oid ? this.unitsById().get(oid) ?? null : null;
  });

  /** True when the acquisition is registered in a pack unit. */
  readonly selectedAcquisitionUnitIsPack = computed(
    () => this.selectedAcquisitionUnit()?.isPack === true
  );

  /**
   * Whether the acquisition unit of a brand-new product is a pack.
   *
   * <p>Pack size is only offered for brand-new products, so an existing
   * product always resolves to false even if its acquisition unit is a pack.</p>
   */
  readonly hasPackUnitSelected = computed(
    () => this.affectsInventory() && this.isNewProduct() && this.selectedAcquisitionUnit()?.isPack === true
  );

  /**
   * Whether the typed product name can be registered as a brand-new product.
   *
   * <p>The create option is offered while typing a term that does not match
   * the name of any returned option and no product has been selected.</p>
   */
  readonly canCreateNewProduct = computed(() => {
    const value = this.productSearchValue();
    return typeof value === 'string' &&
      value.trim().length > 0 &&
      this.selectedProduct() === null;
  });

  constructor() {
    this.acquisitionForm = this.fb.group({
      productSearch: [null],
      acquisitionTypeOid: ['', Validators.required],
      quantity: [0, [Validators.required, Validators.min(1)]],
      realCost: [0, [Validators.required, Validators.min(0)]],
      unitPublicCost: [0, [Validators.min(0)]],
      supplierName: [''],
      invoiceNumber: [''],
      observations: [''],
      // Acquisition unit shared by every flow; for brand-new products it
      // also becomes the product unit
      unitOfMeasure: [null, Validators.required],
      packSize: [null],
      // New product fields
      newProductDescription: [''],
      newProductStock: [0],
      newProductUrlPhoto: [''],
      barcode: ['', Validators.maxLength(PRODUCT_BARCODE_MAX_LENGTH)]
    });

    // A scanned code that matched no product lands in the barcode field so the
    // operator can review or correct it before saving the new product.
    effect(() => {
      if (this.isNewProduct() && this.isScannedCodeTerm() && !this.acquisitionForm.get('barcode')?.value) {
        this.acquisitionForm.get('barcode')?.setValue(this.productSearchValue() as string, { emitEvent: false });
      }
    });

    // The unit catalog can arrive after the product was selected; re-resolving
    // the acquisition unit whenever the offered units change keeps the company
    // default preselected, e.g. for products that declare no units. Signal
    // writes are allowed because syncing the control updates the CVA signals.
    effect(() => {
      this.availableAcquisitionUnits();
      this.syncAcquisitionUnitSelection();
    }, { allowSignalWrites: true });

    this.acquisitionForm.get('realCost')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        this.realCost.set(value || ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);
      });
    this.acquisitionForm.get('quantity')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        this.quantity.set(value ?? ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);
      });
    this.acquisitionForm.get('newProductStock')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        this.newProductStock.set(value || ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);
      });
    this.acquisitionForm.get('productSearch')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        this.productSearchValue.set(value);
        this.clearStaleSelectedProduct(value);
        this.productSearch.emit(this.resolveSearchTerm(value));
        this.syncModeState();
      });
    this.acquisitionForm.get('unitOfMeasure')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        this.selectedAcquisitionUnitOid.set(
          typeof value === 'string' && value.length > 0 ? value : null
        );
        this.syncPackSizeState();
      });
  }

  /**
   * Active units sorted by name for a stable presentation.
   *
   * @returns Sorted copy of the active units.
   */
  private sortedActiveUnits(): readonly UnitOfMeasure[] {
    return [...this.units()].sort((first, second) => first.name.localeCompare(second.name));
  }

  /**
   * Resolves the term handed to the container's product search.
   *
   * <p>Non-inventory acquisitions and the name of the already selected
   * product emit an empty term so the container clears its options instead
   * of firing a useless lookup.</p>
   *
   * @param value Current product search control value.
   * @returns Trimmed search term, or an empty string when no search applies.
   */
  private resolveSearchTerm(value: unknown): string {
    if (!this.affectsInventory() || typeof value !== 'string') {
      return ACQUISITIONS_CONSTANTS.STRINGS.EMPTY;
    }

    const term = value.trim();
    const selected = this.selectedProduct();
    if (selected && term.toLowerCase() === selected.name.trim().toLowerCase()) {
      return ACQUISITIONS_CONSTANTS.STRINGS.EMPTY;
    }
    return term;
  }

  /**
   * Drops a previously selected product once the operator edits its name.
   *
   * <p>Without this the stale product would keep constraining the acquisition
   * unit options while the form already treats the typed text as a brand-new
   * product.</p>
   *
   * @param value Current product search value.
   */
  private clearStaleSelectedProduct(value: unknown): void {
    const product = this.selectedProduct();
    if (!product || typeof value !== 'string') {
      return;
    }

    if (value.trim().toLowerCase() !== product.name.trim().toLowerCase()) {
      this.selectedProduct.set(null);
    }
  }

  /**
   * Synchronizes the derived state with the current mode.
   *
   * <p>The acquisition unit is always required; for brand-new products it
   * also becomes the product unit, so pack size rules follow its selection.</p>
   */
  private syncModeState(): void {
    this.syncAcquisitionUnitSelection();
    this.syncPackSizeState();
  }

  /**
   * Keeps the acquisition unit within the units offered by the current mode.
   *
   * <p>When the operator has exactly one option it is selected automatically;
   * with several options the company default unit is preselected. Otherwise a
   * unit that is no longer offered is cleared so the payload never carries an
   * invalid identifier.</p>
   */
  private syncAcquisitionUnitSelection(): void {
    const available = this.availableAcquisitionUnits();
    const control = this.acquisitionForm.get('unitOfMeasure');
    const current = control?.value;

    if (typeof current === 'string' && available.some(unit => unit.id === current)) {
      return;
    }

    if (available.length === 1) {
      control?.setValue(available[0].id);
      return;
    }

    const defaultUnit = available.find(unit => unit.isDefault);
    if (defaultUnit) {
      control?.setValue(defaultUnit.id);
      return;
    }

    if (current !== null && current !== undefined && current !== '') {
      control?.setValue(null);
    }
  }

  /**
   * Applies the pack-size rules of brand-new products.
   *
   * <p>The field is required and must be a positive integer while a selected
   * attribute is a pack; otherwise it is cleared because the backend must use
   * the product's stored pack size.</p>
   */
  private syncPackSizeState(): void {
    const control = this.acquisitionForm.get('packSize');

    if (this.hasPackUnitSelected()) {
      control?.setValidators([Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]);
    } else {
      control?.clearValidators();
      control?.setValue(null, { emitEvent: false });
    }
    control?.updateValueAndValidity({ emitEvent: false });
  }

  /**
   * Checks whether the product being typed does not exist in the database.
   *
   * @returns true if product doesn't exist in database, false if it exists
   */
  isNewProduct(): boolean {
    if (this.selectedProduct() !== null || this.isSearchingProducts()) {
      return false;
    }

    const productSearchValue = this.productSearchValue();
    if (!productSearchValue || typeof productSearchValue !== 'string') {
      return false;
    }

    const searchTerm = productSearchValue.trim().toLowerCase();
    if (!searchTerm) {
      return false;
    }

    // The typed name only counts as new once the settled options prove no
    // existing product carries that exact name.
    return !this.productOptions().some(p =>
      p.name.trim().toLowerCase() === searchTerm
    );
  }

  /**
   * Whether the current search term looks like a code captured by a scanner.
   *
   * <p>Barcodes and SKUs are digit sequences, so a term made only of digits
   * with a plausible length is treated as a scanned code that can prefill the
   * barcode field of a brand-new product.</p>
   *
   * @returns True when the typed term is a digit sequence long enough to be a code.
   */
  private isScannedCodeTerm(): boolean {
    const value = this.productSearchValue();
    return typeof value === 'string' &&
      value.trim().length >= ACQUISITIONS_CONSTANTS.SEARCH.SCANNED_CODE_MIN_LENGTH &&
      /^\d+$/.test(value.trim());
  }

  /**
   * Canonical save gate shared by the submit button and the save emission,
   * so the UI and the guard can never disagree.
   *
   * @returns true when the form satisfies every rule of the current mode.
   */
  canSaveAcquisition(): boolean {
    const acquisitionTypeValid = this.acquisitionForm.get('acquisitionTypeOid')?.valid ?? false;
    const realCostValue = this.realCost();
    const realCostValid = realCostValue !== null
      && realCostValue !== undefined
      && realCostValue > 0;
    const unitOfMeasureValid = this.hasValidAcquisitionUnit();

    if (this.affectsInventory()) {
      const isNewProduct = this.isNewProduct();
      const hasProduct = this.selectedProduct() !== null || isNewProduct;
      const quantityValid = isNewProduct
        ? (this.acquisitionForm.get('newProductStock')?.value > 0)
        : (this.acquisitionForm.get('quantity')?.valid ?? false);
      const unitPublicCostValid = this.acquisitionForm.get('unitPublicCost')?.valid ?? false;
      const packSizeValid = !isNewProduct || !this.hasPackUnitSelected() || this.isPackSizeValid();

      return hasProduct &&
             acquisitionTypeValid &&
             quantityValid &&
             realCostValid &&
             unitPublicCostValid &&
             unitOfMeasureValid &&
             packSizeValid &&
             this.branchAssignmentsValid() &&
             (!isNewProduct || this.productFieldsValid());
    }

    const productSearchValue = this.productSearchValue();
    const hasProductName = productSearchValue != null &&
      (typeof productSearchValue === 'string' ? productSearchValue.trim() !== '' : true);
    return hasProductName && acquisitionTypeValid && realCostValid && unitOfMeasureValid;
  }

  /**
   * Whether the selected acquisition unit belongs to the units offered by the
   * current product or, for non-inventory acquisitions, to the active catalog.
   *
   * @returns True when the acquisition unit is valid.
   */
  private hasValidAcquisitionUnit(): boolean {
    const current = this.acquisitionForm.get('unitOfMeasure')?.value;
    return typeof current === 'string' &&
      current.length > 0 &&
      this.availableAcquisitionUnits().some(unit => unit.id === current);
  }

  /**
   * Whether the pack size is a positive integer.
   *
   * @returns True when the pack size is valid.
   */
  private isPackSizeValid(): boolean {
    const value = Number(this.acquisitionForm.get('packSize')?.value);
    return Number.isInteger(value) && value > 0;
  }

  readonly unitRealCost = computed(() => {
    const cost = this.realCost();
    const qty = this.isNewProduct()
      ? this.newProductStock()
      : this.quantity();
    return qty > 0 ? cost / qty : 0;
  });

  /**
   * Handles changes in the acquisition type selection.
   * Updates form validation and clears hidden field values when switching between types.
   */
  onAcquisitionTypeChange(): void {
    const selectedId = this.acquisitionForm.get('acquisitionTypeOid')?.value;
    this.selectedAcquisitionTypeId.set(selectedId);
    this.updateValidationBasedOnAcquisitionType();
  }

  /**
   * Updates form validation based on the selected acquisition type.
   * When affectsInventory is false, removes required validators from hidden fields.
   * When affectsInventory is true, adds required validators back.
   * Also clears values when switching from affectsInventory=true to false.
   */
  private updateValidationBasedOnAcquisitionType(): void {
    const unitPublicCostControl = this.acquisitionForm.get('unitPublicCost');
    const quantityControl = this.acquisitionForm.get('quantity');
    const realCostControl = this.acquisitionForm.get('realCost');
    const newProductDescriptionControl = this.acquisitionForm.get('newProductDescription');
    const newProductStockControl = this.acquisitionForm.get('newProductStock');
    const newProductUrlPhotoControl = this.acquisitionForm.get('newProductUrlPhoto');
    const productSearchControl = this.acquisitionForm.get('productSearch');
    const unitOfMeasureControl = this.acquisitionForm.get('unitOfMeasure');
    const packSizeControl = this.acquisitionForm.get('packSize');
    const barcodeControl = this.acquisitionForm.get('barcode');

    const selectedId = this.acquisitionForm.get('acquisitionTypeOid')?.value;
    const selectedType = this.acquisitionTypes().find(type => type.id === selectedId);
    const affectsInv = selectedType?.affectsInventory ?? false;

    // Any acquisition type change resets the type-specific values so no cost
    // or product state from the previous type leaks into the new one
    // (legacy only cleared them when leaving inventory types).
    realCostControl?.setValue(ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);
    unitPublicCostControl?.setValue(ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);
    quantityControl?.setValue(ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);
    productSearchControl?.setValue(ACQUISITIONS_CONSTANTS.STRINGS.EMPTY);
    newProductDescriptionControl?.setValue(ACQUISITIONS_CONSTANTS.STRINGS.EMPTY);
    newProductStockControl?.setValue(ACQUISITIONS_CONSTANTS.NUMBERS.ZERO);
    newProductUrlPhotoControl?.setValue(ACQUISITIONS_CONSTANTS.STRINGS.EMPTY);
    unitOfMeasureControl?.setValue(null);
    packSizeControl?.setValue(null, { emitEvent: false });
    barcodeControl?.setValue(ACQUISITIONS_CONSTANTS.STRINGS.EMPTY);
    this.selectedProduct.set(null);
    this.manualUnitRealCost.set(null);
    this.branchAssignments.set([]);

    if (affectsInv) {
      // Add required validators back
      unitPublicCostControl?.setValidators([Validators.required, Validators.min(0)]);
      quantityControl?.setValidators([Validators.required, Validators.min(1)]);
      newProductDescriptionControl?.setValidators([Validators.required]);
    } else {
      // Remove required validators
      unitPublicCostControl?.clearValidators();
      quantityControl?.clearValidators();
      newProductDescriptionControl?.clearValidators();
    }

    // Always update validity
    realCostControl?.updateValueAndValidity();
    unitPublicCostControl?.updateValueAndValidity();
    quantityControl?.updateValueAndValidity();
    productSearchControl?.updateValueAndValidity();
    newProductDescriptionControl?.updateValueAndValidity();
    newProductStockControl?.updateValueAndValidity();
    newProductUrlPhotoControl?.updateValueAndValidity();
    unitOfMeasureControl?.updateValueAndValidity();
    packSizeControl?.updateValueAndValidity({ emitEvent: false });

    this.syncModeState();
  }

  /**
   * Applies the branch total emitted by the shared assignment table.
   *
   * <p>The acquired quantity is derived from the branch breakdown, so the
   * total lands on the quantity control of the current flow: `quantity` for
   * existing products and `newProductStock` for brand-new products.</p>
   *
   * @param total Sum of the assigned branch quantities.
   */
  onBranchTotalChange(total: number): void {
    const controlName = this.isNewProduct() ? 'newProductStock' : 'quantity';
    this.acquisitionForm.get(controlName)?.setValue(total);
    this.syncRealCostWithBranches(total);
  }

  /**
   * Reads the unit real cost typed for an existing product acquired by branches.
   *
   * @param event Input event of the unit real cost field.
   */
  onUnitRealCostInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim();
    const parsed = value === '' ? null : Number(value);
    this.manualUnitRealCost.set(parsed !== null && !Number.isNaN(parsed) ? parsed : null);
    this.syncRealCostWithBranches(this.branchAssignmentsTotal());
  }

  /**
   * Defaults the real cost to `unit real cost × branch total in base units`.
   *
   * <p>Only applies while an existing product is distributed through the
   * branch table; the control stays editable so the operator can override the
   * suggestion until the next branch or unit cost change.</p>
   *
   * @param total Branch total in the acquisition unit.
   */
  private syncRealCostWithBranches(total: number): void {
    const unitCost = this.manualUnitRealCost();
    if (!this.isUnitRealCostEditable() || unitCost === null) {
      return;
    }
    this.acquisitionForm.get('realCost')?.setValue(unitCost * this.branchBaseTotal(total));
  }

  /**
   * Selects an existing product and populates the form.
   *
   * @param product Product to select.
   */
  selectProduct(product: Product): void {
    this.selectedProduct.set(product);
    this.manualUnitRealCost.set(product.unitRealCost);
    this.acquisitionForm.patchValue({
      productSearch: product.name,
      realCost: product.realCost,
      unitPublicCost: product.unitPublicCost,
      packSize: null,
      barcode: product.barcode ?? ACQUISITIONS_CONSTANTS.STRINGS.EMPTY
    });
    this.syncRealCostWithBranches(this.branchAssignmentsTotal());
    this.syncModeState();
  }

  /**
   * Selects the option to create a new product.
   */
  selectNewProductOption(): void {
    this.selectedProduct.set(null);
    this.manualUnitRealCost.set(null);
    this.acquisitionForm.patchValue({
      realCost: 0,
      unitPublicCost: 0,
      unitOfMeasure: null,
      packSize: null
    });
    this.syncModeState();
  }

  /**
   * Validates the numeric new-product fields.
   *
   * Legacy note: the original implementation compared the description against
   * an always-truthy rxjs constant (`EMPTY` imported from 'rxjs'), so an empty
   * description never actually blocked saving. We intentionally keep that
   * observable behavior until the backend contract is revisited.
   *
   * @returns True if all numeric fields are within valid ranges.
   */
  productFieldsValid(): boolean {
    const stock = this.acquisitionForm.get('newProductStock')?.value;
    const realCost = this.acquisitionForm.get('realCost')?.value;
    const unitPublicCost = this.acquisitionForm.get('unitPublicCost')?.value;

    return stock >= 0 && realCost >= 0 && unitPublicCost >= 0;
  }

  /**
   * Emits the save request with the current raw form state.
   * The canonical gate keeps the button and the emission aligned.
   */
  onSave(): void {
    if (!this.canSaveAcquisition()) {
      return;
    }
    this.save.emit(this.buildFormModel());
  }

  /** Emits the cancel request. */
  onCancel(): void {
    this.cancel.emit();
  }

  /**
   * Builds the raw view model handed to the container's mapper.
   */
  private buildFormModel(): AcquisitionFormModel {
    const value = (name: string) => this.acquisitionForm.get(name)?.value;
    const isNewProduct = this.isNewProduct();
    const affectsInventory = this.affectsInventory();
    const unitOfMeasure: string | null = value('unitOfMeasure') ?? null;
    const packSize = value('packSize');
    return {
      acquisitionTypeOid: value('acquisitionTypeOid'),
      productSearchRaw: value('productSearch'),
      isNewProduct,
      affectsInventory,
      unitOfMeasures: this.resolveProductUnitOids(isNewProduct, affectsInventory, unitOfMeasure),
      unitOfMeasure,
      packSize: isNewProduct && this.hasPackUnitSelected() && packSize != null
        ? Number(packSize)
        : null,
      quantity: value('quantity'),
      realCost: value('realCost'),
      unitPublicCost: value('unitPublicCost'),
      supplierName: value('supplierName'),
      invoiceNumber: value('invoiceNumber'),
      observations: value('observations'),
      newProductDescription: value('newProductDescription'),
      newProductStock: value('newProductStock'),
      barcode: value('barcode'),
      branches: affectsInventory ? [...this.branchAssignments()] : []
    };
  }

  /**
   * Resolves the product units carried by the request.
   *
   * <p>A brand-new product sends the acquisition unit as its only declared
   * unit. An existing product that declares none sends the acquisition unit
   * so the backend can backfill the association while leaving the rest of
   * the product untouched. Existing products with units send nothing because
   * their attributes are read-only.</p>
   *
   * @param isNewProduct Whether the acquisition creates a product.
   * @param affectsInventory Whether the type affects inventory.
   * @param unitOfMeasure Selected acquisition unit.
   * @returns Unit identifiers to associate with the product.
   */
  private resolveProductUnitOids(
    isNewProduct: boolean,
    affectsInventory: boolean,
    unitOfMeasure: string | null
  ): string[] {
    if (!affectsInventory) {
      return [];
    }

    if (isNewProduct) {
      return unitOfMeasure ? [unitOfMeasure] : [];
    }

    const product = this.selectedProduct();
    const declaresUnits = (product?.unitOfMeasures?.length ?? 0) > 0;
    return product && !declaresUnits && unitOfMeasure ? [unitOfMeasure] : [];
  }

  /**
   * Resets the form to its initial state.
   */
  resetForm(): void {
    this.acquisitionForm.reset({
      productSearch: null,
      acquisitionTypeOid: ACQUISITIONS_CONSTANTS.STRINGS.EMPTY,
      quantity: ACQUISITIONS_CONSTANTS.NUMBERS.ZERO,
      realCost: ACQUISITIONS_CONSTANTS.NUMBERS.ZERO,
      unitPublicCost: ACQUISITIONS_CONSTANTS.NUMBERS.ZERO,
      supplierName: ACQUISITIONS_CONSTANTS.STRINGS.EMPTY,
      invoiceNumber: ACQUISITIONS_CONSTANTS.STRINGS.EMPTY,
      observations: ACQUISITIONS_CONSTANTS.STRINGS.EMPTY,
      unitOfMeasure: null,
      packSize: null,
      newProductDescription: ACQUISITIONS_CONSTANTS.STRINGS.EMPTY,
      newProductStock: ACQUISITIONS_CONSTANTS.NUMBERS.ZERO,
      newProductUrlPhoto: ACQUISITIONS_CONSTANTS.STRINGS.EMPTY,
      barcode: ACQUISITIONS_CONSTANTS.STRINGS.EMPTY
    });
    this.selectedProduct.set(null);
    this.selectedAcquisitionUnitOid.set(null);
    this.manualUnitRealCost.set(null);
    this.branchAssignments.set([]);
    this.syncModeState();
  }

  /**
   * Formats a product price for the search option buttons.
   *
   * @param value Amount to format.
   * @returns Localized currency text.
   */
  formatCurrency(value: number): string {
    return formatCurrencyUtil(value);
  }
}
