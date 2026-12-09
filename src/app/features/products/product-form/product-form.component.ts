import { ChangeDetectionStrategy, Component, computed, DestroyRef, EventEmitter, inject, Input, OnChanges, OnInit, Output, SimpleChanges, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { Product, ProductBranch } from '@core/domain/models/product.model';
import { PRODUCT_DESCRIPTION_MAX_LENGTH, PRODUCT_NAME_MAX_LENGTH } from '@core/domain/models/product.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { Branch } from '@core/domain/models/branch.model';
import { ProductFormPayload } from '@core/application/dto/product-request.dto';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { UnitOfMeasureSelectComponent } from '@shared/components/unit-of-measure-select/unit-of-measure-select.component';
import { I18nService } from '@core/i18n/i18n.service';

@Component({
  selector: 'app-product-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatSelectModule,
    UnitOfMeasureSelectComponent
  ],
  templateUrl: './product-form.component.html',
  styleUrls: ['./product-form.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductFormComponent implements OnInit, OnChanges {
  @Input() product: Product | null = null;
  @Input() isEdit = false;
  @Input() companyOid?: string;
  @Output() formSubmit = new EventEmitter<ProductFormPayload>();

  readonly form = signal<FormGroup | null>(null);
  readonly isEditMode = signal<boolean>(false);
  readonly units = signal<readonly UnitOfMeasure[]>([]);
  readonly selectedUnitOids = signal<readonly string[]>([]);
  readonly branchAssignments = signal<readonly ProductBranch[]>([]);
  readonly selectedBranchOid = signal<string | null>(null);
  readonly branchQuantity = signal<number | null>(null);
  readonly hasBranchAssignments = computed(() => this.branchAssignments().length > 0);
  private readonly hadInitialBranchAssignments = signal<boolean>(false);

  /**
   * Whether the stock is derived from the branch assignment table.
   *
   * <p>Once a product already had assignments, removing all of them keeps the
   * stock under the table control so it collapses to zero and the backend can
   * clear the branches without a stock mismatch.</p>
   */
  readonly isStockManagedByBranches = computed(
    () => this.hasBranchAssignments() || this.hadInitialBranchAssignments()
  );

  readonly branchCatalog = signal<readonly Branch[]>([]);

  /**
   * Branches loaded by the container when the dialog opens.
   *
   * @param branches Non-deleted branches of the resolved company.
   */
  @Input() set availableBranches(branches: readonly Branch[] | null | undefined) {
    this.branchCatalog.set(branches ?? []);
  }

  /**
   * Branches that can still be assigned to the product.
   *
   * <p>A branch already present in the table is removed from the selector so
   * the same branch cannot be assigned twice.</p>
   */
  readonly selectableBranches = computed(() => {
    const assigned = new Set(this.branchAssignments().map((branch) => branch.branchOid));
    return this.branchCatalog().filter((branch) => !assigned.has(branch.id));
  });

  readonly canAddBranch = computed(() => {
    const quantity = this.branchQuantity();
    return (
      this.selectedBranchOid() !== null &&
      quantity !== null &&
      Number.isInteger(quantity) &&
      quantity >= 0
    );
  });

  /**
   * Whether there are branches available.
   *
   * <p>The table is required if there are branches available.</p>
   */
  hasBranches(): boolean {
    return this.branchCatalog().length > 0;
  }

  /**
   * Whether there is at least one branch available.
   */
  hasOneOrMoreBranchesForSave(): boolean {
    return this.branchAssignments().length > 0;
  }

  /**
   * Whether the branch is required.
   *
   * <p>The branch is required if there are branches available and no branches have been saved.</p>
   */
  isBranchRequired(): boolean {
    if (this.hasBranches() && !this.hasOneOrMoreBranchesForSave()) {
      return true;
    }
    return false;
  }

  /**
   * Whether the current selection includes a unit flagged as a pack.
   *
   * <p>Pack size is only meaningful for products sold by packs, so the field
   * is shown and required only in that case.</p>
   */
  readonly hasPackUnitSelected = computed(() => {
    const selected = this.selectedUnitOids();
    return selected.length > 0 && this.units().some((unit) => unit.isPack && selected.includes(unit.id));
  });

  private readonly destroyRef = inject(DestroyRef);

  private readonly dialogRef = inject(MatDialogRef<ProductFormComponent>);
  private readonly unitOfMeasureCatalog = inject(UnitOfMeasureCatalogService);
  private readonly dialogData = inject(MAT_DIALOG_DATA, { optional: true }) as {
    product?: Product | null;
    isEdit?: boolean;
    companyOid?: string;
    branches?: readonly Branch[];
  } | null;

  constructor(
    private readonly formBuilder: FormBuilder,
    readonly i18nService: I18nService
  ) {}

  ngOnInit(): void {
    this.syncInputsFromDialogData();
    this.buildForm();
    this.loadUnits();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['product'] || changes['isEdit']) {
      this.buildForm();
    }
  }

  private syncInputsFromDialogData(): void {
    if (!this.dialogData) {
      return;
    }

    this.product = this.dialogData.product ?? this.product;
    this.isEdit = this.dialogData.isEdit ?? this.isEdit;
    this.companyOid = this.dialogData.companyOid ?? this.companyOid;
    this.availableBranches = this.dialogData.branches ?? this.branchCatalog();
  }

  private buildForm(): void {
    this.isEditMode.set(this.isEdit);
    this.restoreBranchAssignments();
    const unitValidators = this.isEdit ? [] : [Validators.required];
    const form = this.formBuilder.group({
      name: [this.product?.name ?? '', [Validators.required, Validators.maxLength(PRODUCT_NAME_MAX_LENGTH)]],
      description: [this.product?.description ?? '', [Validators.required, Validators.maxLength(PRODUCT_DESCRIPTION_MAX_LENGTH)]],
      unitOfMeasures: [this.product?.unitOfMeasures ?? [], unitValidators],
      packSize: [this.product?.packSize ?? null],
      stock: [this.product?.stock ?? 0, [Validators.required, Validators.min(0)]],
      realCost: [this.product?.realCost ?? 0, [Validators.required, Validators.min(0)]],
      unitRealCost: [this.product?.unitRealCost ?? 0, [Validators.required, Validators.min(0)]],
      unitPublicCost: [this.product?.unitPublicCost ?? 0, [Validators.required, Validators.min(0)]],
    });

    this.form.set(form);
    this.syncPackSizeState(form);
    form.controls['unitOfMeasures'].valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncPackSizeState(form));
  }



  /**
   * Restore branch assignments from the product being edited.
   */
  private restoreBranchAssignments(): void {
    const assignments = this.product?.branches ?? [];
    this.hadInitialBranchAssignments.set(assignments.length > 0);
    this.branchAssignments.set(
      assignments.map((branch) => ({
        branchOid: branch.branchOid,
        branchName: branch.branchName,
        quantity: branch.quantity
      }))
    );
    this.selectedBranchOid.set(null);
    this.branchQuantity.set(null);
  }

  /**
   * Selects the branch whose quantity is about to be assigned.
   *
   * @param branchOid Selected branch identifier, or null to clear it.
   */
  onBranchSelected(branchOid: string | null): void {
    this.selectedBranchOid.set(branchOid);
    this.branchQuantity.set(null);
  }

  /**
   * Reads the quantity typed for the selected branch.
   *
   * @param event Input event of the quantity field.
   */
  onBranchQuantityInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim();
    this.branchQuantity.set(value === '' ? null : Number(value));
  }

  /**
   * Adds the selected branch with its quantity to the assignment table.
   */
  addBranchAssignment(): void {
    const branchOid = this.selectedBranchOid();
    const quantity = this.branchQuantity();
    if (branchOid === null || quantity === null || !this.canAddBranch()) {
      return;
    }

    const branch = this.branchCatalog().find((current) => current.id === branchOid);
    if (!branch || this.branchAssignments().some((assignment) => assignment.branchOid === branchOid)) {
      return;
    }

    this.branchAssignments.update((assignments) => [
      ...assignments,
      { branchOid: branch.id, branchName: branch.name, quantity }
    ]);
    this.onBranchSelected(null);
    this.syncStockWithAssignments();
  }

  /**
   * Updates the quantity of a branch already shown in the table.
   *
   * @param branchOid Branch whose quantity changed.
   * @param event Input event of the table quantity field.
   */
  onAssignmentQuantityChanged(branchOid: string, event: Event): void {
    const rawQuantity = (event.target as HTMLInputElement).value.trim();
    const quantity = Number(rawQuantity);
    if (rawQuantity === '' || !Number.isInteger(quantity) || quantity < 0) {
      return;
    }

    this.branchAssignments.update((assignments) =>
      assignments.map((assignment) =>
        assignment.branchOid === branchOid ? { ...assignment, quantity } : assignment
      )
    );
    this.syncStockWithAssignments();
  }

  /**
   * Removes a branch assignment from the table.
   *
   * @param branchOid Branch to remove.
   */
  removeBranchAssignment(branchOid: string): void {
    this.branchAssignments.update((assignments) =>
      assignments.filter((assignment) => assignment.branchOid !== branchOid)
    );
    this.syncStockWithAssignments();
  }

  /**
   * Keeps the total stock equal to the sum of the branch quantities.
   *
   * <p>The backend rejects branch assignments whose quantities do not add up
   * to the product stock, so the total is derived from the table whenever a
   * branch is added, changed or removed.</p>
   */
  private syncStockWithAssignments(): void {
    const form = this.form();
    if (!form) {
      return;
    }

    const total = this.branchAssignments().reduce(
      (sum, assignment) => sum + assignment.quantity,
      0
    );
    form.controls['stock'].setValue(total);
  }

  /**
   * Keeps the pack size control in sync with the selected units.
   *
   * <p>When at least one selected unit is a pack, the pack size becomes
   * required and must be a positive integer. Otherwise the validators are
   * removed because the field does not apply.</p>
   *
   * @param form Form whose pack size control must be synchronized.
   */
  private syncPackSizeState(form: FormGroup): void {
    const selected = form.controls['unitOfMeasures'].value;
    this.selectedUnitOids.set(Array.isArray(selected) ? selected : []);

    const packSizeControl = form.controls['packSize'];
    if (this.hasPackUnitSelected()) {
      packSizeControl.setValidators([Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]);
    } else {
      packSizeControl.clearValidators();
    }
    packSizeControl.updateValueAndValidity({ emitEvent: false });
  }

  /**
   * Loads the active units of measure offered by the selector.
   */
  private loadUnits(): void {
    this.unitOfMeasureCatalog.getActiveUnits(this.companyOid).subscribe({
      next: (units) => {
        this.units.set(units);
        const form = this.form();
        if (form) {
          this.syncPackSizeState(form);
        }
      },
      error: () => this.units.set([])
    });
  }

  submit(): void {
    const form = this.form();
    if (!form || form.invalid) {
      form?.markAllAsTouched();
      return;
    }

    const payload: ProductFormPayload = {
      name: form.value.name,
      description: form.value.description,
      unitOfMeasures: [...(form.value.unitOfMeasures ?? [])],
      stock: Number(form.value.stock),
      realCost: Number(form.value.realCost),
      unitRealCost: Number(form.value.unitRealCost),
      unitPublicCost: Number(form.value.unitPublicCost)
    };

    if (this.hasPackUnitSelected()) {
      payload.packSize = Number(form.value.packSize);
    }

    if (this.shouldIncludeBranches()) {
      payload.branches = this.branchAssignments().map((assignment) => ({
        branchOid: assignment.branchOid,
        quantity: assignment.quantity
      }));
    }

    this.formSubmit.emit(payload);
  }

  /**
   * Sets the unit real cost based on the real cost and stock.
   */
  setUnitRealCost(): void {
    const form = this.form();
    const realCost = form?.value.realCost;
    const stock = form?.value.stock;
    if (form && realCost && stock) {
      form.controls['unitRealCost'].setValue(realCost / stock);
    }
  }

  /**
   * Whether the payload must carry branch assignments.
   *
   * <p>New products without assignments keep the legacy payload untouched.
   * An edited product that already had assignments sends an empty list when
   * all of them were removed, so the backend clears them.</p>
   *
   * @returns True when the `branches` field must be included.
   */
  private shouldIncludeBranches(): boolean {
    return this.branchAssignments().length > 0 || (this.isEdit && this.hadInitialBranchAssignments());
  }

  isAddBranchesIsRequired(): boolean {
    return this.isEdit && this.hadInitialBranchAssignments();
  }

  cancel(): void {
    this.dialogRef.close();
  }

  get formGroup(): FormGroup | null {
    return this.form();
  }

  get title(): string {
    return this.isEdit
      ? this.i18nService.translate('PRODUCTS.MODAL.EDIT_TITLE')
      : this.i18nService.translate('PRODUCTS.MODAL.CREATE_TITLE');
  }

  get submitLabel(): string {
    return this.isEdit
      ? this.i18nService.translate('PRODUCTS.FORM.SAVE_CHANGES')
      : this.i18nService.translate('PRODUCTS.FORM.CREATE');
  }

  get isSubmitDisabled(): boolean {
    const form = this.form();
    if (!form) {
      return true;
    }

    return form.invalid || (this.isEdit && !form.dirty);
  }
}
