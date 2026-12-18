import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '@core/auth/auth.service';
import { BranchesService } from '@core/application/branches/branches.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { applyCompanySelection } from '@core/application/companies/company-selection.utils';
import {
  ProductTransferFormModel,
  ProductTransferLineDraft
} from '@core/application/dto/product-transfer-form.model';
import { NotificationService } from '@core/application/notifications/notification.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { ProductsService } from '@core/application/products/products.service';
import {
  toCreateProductTransferRequest,
  toUpdateProductTransferRequest
} from '@core/application/product-transfers/product-transfer-request.mapper';
import { ProductTransfersService } from '@core/application/product-transfers/product-transfers.service';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { Branch } from '@core/domain/models/branch.model';
import { Company } from '@core/domain/models/company.model';
import { Product } from '@core/domain/models/product.model';
import { ProductTransfer, ProductTransferItem } from '@core/domain/models/product-transfer.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { I18nService } from '@core/i18n/i18n.service';
import { PRODUCT_TRANSFERS_CONSTANTS } from '@shared/constants/product-transfers.constants';
import { openConfirmationDialog } from '@shared/utils/dialog.utils';
import { resolveTransferUnit } from '../product-transfer-units.utils';

/**
 * Validated route and quantity shared by every line of one product addition.
 */
interface TransferLineContext {
  readonly quantity: number;
  readonly originOid: string;
  readonly destinationOid: string;
}

/**
 * Create/edit form for product transfers.
 *
 * <p>Both routes share this component. The form assembles one route (origin and
 * destination branch) and a list of product lines; every line carries the same
 * route snapshots so the backend receives an exact, self-contained payload. A
 * barcode search adds the product immediately, while a name search offers up
 * to three matches for the operator to pick.</p>
 */
@Component({
  selector: 'app-product-transfer-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule
  ],
  templateUrl: './product-transfer-form.component.html',
  styleUrls: ['./product-transfer-form.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductTransferFormComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly productsService = inject(ProductsService);
  private readonly productTransfersService = inject(ProductTransfersService);
  private readonly companiesService = inject(CompaniesService);
  private readonly branchesService = inject(BranchesService);
  private readonly companySelection = inject(CompanySelectionService);
  private readonly unitOfMeasureCatalog = inject(UnitOfMeasureCatalogService);
  private readonly permissionService = inject(PermissionService);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  readonly i18nService = inject(I18nService);

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly transferId = this.route.snapshot.paramMap.get('id');
  private readonly sessionBranchOid = this.authService.getBranchOid();

  readonly isEdit = this.transferId !== null;
  readonly titleKey = this.isEdit
    ? PRODUCT_TRANSFERS_CONSTANTS.TITLES.EDIT
    : PRODUCT_TRANSFERS_CONSTANTS.TITLES.CREATE;
  readonly canSelectCompany = this.permissionService.isRoot();
  readonly displayedColumns = ['quantity', 'product', 'actions'];
  readonly moduleRoute = PRODUCT_TRANSFERS_CONSTANTS.ROUTE;
  readonly emptyValue = PRODUCT_TRANSFERS_CONSTANTS.DISPLAY.EMPTY_VALUE;

  readonly companies = signal<Company[]>([]);
  readonly companyOid = this.companySelection.companyOid;
  readonly branches = signal<Branch[]>([]);
  readonly units = signal<readonly UnitOfMeasure[]>([]);
  readonly originBranchOid = signal<string | null>(null);
  readonly originBranchName = signal('');
  readonly destinationBranchOid = signal<string | null>(null);
  readonly destinationBranchName = signal('');
  readonly isOriginLocked = signal(false);
  readonly lines = signal<ProductTransferLineDraft[]>([]);
  readonly searchResults = signal<Product[]>([]);
  readonly noSearchResults = signal(false);
  readonly isSearching = signal(false);
  readonly isSaving = signal(false);
  readonly isLoadingTransfer = signal(false);
  readonly hasNoBranches = signal(false);

  readonly searchControl = this.fb.nonNullable.group({ search: '' });
  readonly quantityControl = this.fb.nonNullable.control<number>(PRODUCT_TRANSFERS_CONSTANTS.QUANTITY.DEFAULT, [
    Validators.required,
    Validators.min(PRODUCT_TRANSFERS_CONSTANTS.QUANTITY.MIN)
  ]);

  /** Branches that can receive the transfer, excluding the origin branch. */
  readonly destinationBranches = computed(() =>
    this.branches().filter((branch) => branch.id !== this.originBranchOid())
  );

  /** Whether product entry controls are usable for the resolved company. */
  readonly canAddProducts = computed(
    () =>
      !this.isCompanyRequired() &&
      !this.hasNoBranches() &&
      this.branches().length > 0 &&
      !!this.originBranchOid() &&
      !!this.destinationBranchOid() &&
      this.originBranchOid() !== this.destinationBranchOid()
  );

  /** Whether the transfer can be submitted. */
  readonly canSubmit = computed(
    () =>
      this.canAddProducts() &&
      this.lines().length > 0 &&
      this.lines().every(
        (line) =>
          Number.isInteger(line.quantity) &&
          line.quantity > 0 &&
          !!line.unitOfMeasureOid
      )
  );

  /**
   * Initializes the page, restoring the session company and branch and loading
   * the catalogs needed to assemble a transfer.
   */
  ngOnInit(): void {
    this.applySessionBranch();

    if (this.canSelectCompany) {
      this.loadCompanies();
    }

    if (!this.isCompanyRequired()) {
      this.initializeCompanyData();
    }

    this.subscribeToSearch();
    this.syncEntryControls();
  }

  /**
   * Whether a root session still needs to pick the owning company.
   *
   * @returns True while no company has been selected.
   */
  isCompanyRequired(): boolean {
    return this.canSelectCompany && !this.companyOid();
  }

  /**
   * Preselects and locks the origin branch carried by the session token.
   */
  private applySessionBranch(): void {
    if (!this.sessionBranchOid) {
      return;
    }

    this.originBranchOid.set(this.sessionBranchOid);
    this.isOriginLocked.set(true);
  }

  /**
   * Loads the active companies available to a root session.
   */
  private loadCompanies(): void {
    this.companiesService
      .getActiveCompanies()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: ApiResponse<Company[]>) => this.companies.set(response.data ?? []),
        error: () =>
          this.notifications.error(
            this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_LOADING_COMPANIES)
          )
      });
  }

  /**
   * Loads every company-scoped catalog needed by the form.
   *
   * <p>Called once for the restored company and again only when a root session
   * actually changes its selection, so branches are never reloaded just because
   * the page was revisited.</p>
   */
  private initializeCompanyData(): void {
    this.loadUnits();
    this.loadBranches(() => {
      if (this.isEdit && this.transferId) {
        this.loadTransfer(this.transferId);
      }
    });
  }

  /**
   * Loads the active units used to resolve the unit of newly added products.
   */
  private loadUnits(): void {
    this.unitOfMeasureCatalog
      .getActiveUnits(this.companyOid() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (units) => this.units.set(units),
        error: () => {
          this.units.set([]);
          this.notifications.error(
            this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_LOADING_UNITS)
          );
        }
      });
  }

  /**
   * Loads the non-deleted branches of the resolved company.
   *
   * <p>Every branch is loaded, like the sale form does, so the origin branch
   * carried by the session token always resolves even when it is inactive.</p>
   *
   * @param onLoaded Callback invoked after the branch state is settled.
   */
  private loadBranches(onLoaded?: () => void): void {
    this.branchesService
      .getBranches(this.companyOid() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const branches = response.data ?? [];
          this.branches.set(branches);
          this.hasNoBranches.set(branches.length === 0);
          if (branches.length === 0) {
            this.notifications.error(
              this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.NO_BRANCHES)
            );
          }
          this.syncRouteNames();
          this.syncEntryControls();
          onLoaded?.();
        },
        error: () => {
          this.branches.set([]);
          this.hasNoBranches.set(true);
          this.notifications.error(
            this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_LOADING_BRANCHES)
          );
          this.syncEntryControls();
          onLoaded?.();
        }
      });
  }

  /**
   * Loads an existing transfer and turns its stored lines into editable drafts.
   *
   * @param transferId Identifier from the edit route.
   */
  private loadTransfer(transferId: string): void {
    this.isLoadingTransfer.set(true);
    this.productTransfersService
      .getTransferById(transferId, this.companyOid() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const transfer = response.data;
          const first = transfer.products[0];

          if (first) {
            this.originBranchOid.set(first.originBranchOid);
            this.originBranchName.set(first.originBranchName);
            this.destinationBranchOid.set(first.destinationBranchOid);
            this.destinationBranchName.set(first.destinationBranchName);
          }

          this.lines.set(transfer.products.map((item) => this.toDraftLine(item)));
          this.isLoadingTransfer.set(false);
          this.syncEntryControls();
        },
        error: (error: unknown) => {
          this.isLoadingTransfer.set(false);
          this.notifications.error(
            extractApiErrorMessage(
              error,
              this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_LOADING_TRANSFER)
            )
          );
        }
      });
  }

  /**
   * Rebuilds an editable line from a stored transfer item.
   *
   * <p>The transfer response carries the product and unit snapshots needed by
   * the payload, so the line can be saved without another product lookup.</p>
   *
   * @param item Stored transfer item.
   * @returns Editable form line.
   */
  private toDraftLine(item: ProductTransferItem): ProductTransferLineDraft {
    const product = this.productFromItem(item);
    const resolved = item.unitOfMeasureOid
      ? { oid: item.unitOfMeasureOid, name: item.unitName ?? '' }
      : resolveTransferUnit(product, this.units());

    return {
      product,
      quantity: item.quantity,
      unitOfMeasureOid: resolved?.oid ?? '',
      unitOfMeasureName: resolved?.name ?? '',
      originBranchOid: item.originBranchOid,
      originBranchName: item.originBranchName,
      destinationBranchOid: item.destinationBranchOid,
      destinationBranchName: item.destinationBranchName
    };
  }

  /**
   * Builds the minimal product snapshot needed by the request mapper.
   *
   * @param item Stored transfer item.
   * @returns Product draft with the authoritative identifier and name.
   */
  private productFromItem(item: ProductTransferItem): Product {
    return {
      id: item.productOid,
      name: item.productName,
      description: '',
      unitOfMeasures: item.unitOfMeasureOid ? [item.unitOfMeasureOid] : [],
      stock: 0,
      code: '',
      realCost: 0,
      unitRealCost: 0,
      unitPublicCost: 0,
      isActive: true
    };
  }

  /**
   * Handles a company selection and restarts the form with its catalogs.
   *
   * <p>The branch catalog is reloaded only when the company actually changes;
   * selecting the already active company is a no-op.</p>
   *
   * @param companyOid Selected company identifier, or null to clear it.
   */
  onCompanySelected(companyOid: string | null): void {
    applyCompanySelection(this.companySelection, companyOid, () => {
      this.resetForm();

      if (companyOid) {
        this.initializeCompanyData();
        this.focusSearch();
      }
    });
  }

  /**
   * Handles an origin branch selection and reapplies it to every line.
   *
   * @param branchOid Selected branch identifier, or null to clear it.
   */
  onOriginSelected(branchOid: string | null): void {
    this.originBranchOid.set(branchOid);
    this.originBranchName.set(this.branchName(branchOid));

    if (branchOid === this.destinationBranchOid()) {
      this.clearDestination();
    }

    this.applyRouteToLines();
    this.syncEntryControls();
  }

  /**
   * Handles a destination branch selection and reapplies it to every line.
   *
   * @param branchOid Selected branch identifier, or null to clear it.
   */
  onDestinationSelected(branchOid: string | null): void {
    this.destinationBranchOid.set(branchOid);
    this.destinationBranchName.set(this.branchName(branchOid));
    this.applyRouteToLines();
    this.syncEntryControls();
  }

  /**
   * Resolves a branch name from the loaded catalog.
   *
   * @param branchOid Branch identifier.
   * @returns Branch name, or an empty string when unresolved.
   */
  private branchName(branchOid: string | null): string {
    return this.branches().find((branch) => branch.id === branchOid)?.name ?? '';
  }

  /**
   * Clears the destination branch after it conflicts with a new origin.
   */
  private clearDestination(): void {
    this.destinationBranchOid.set(null);
    this.destinationBranchName.set('');
  }

  /**
   * Keeps every draft line aligned with the currently selected route.
   */
  private applyRouteToLines(): void {
    const originOid = this.originBranchOid();
    const destinationOid = this.destinationBranchOid();
    if (!originOid || !destinationOid) {
      return;
    }

    const originName = this.originBranchName();
    const destinationName = this.destinationBranchName();

    this.lines.update((lines) =>
      lines.map((line) => ({
        ...line,
        originBranchOid: originOid,
        originBranchName: originName,
        destinationBranchOid: destinationOid,
        destinationBranchName: destinationName
      }))
    );
  }

  /**
   * Updates route names from the branch catalog.
   *
   * <p>Edit routes arrive from the transfer itself; once branches are loaded the
   * current names are used so selectors and confirmation dialogs stay in sync.</p>
   */
  private syncRouteNames(): void {
    const originOid = this.originBranchOid();
    if (originOid) {
      this.originBranchName.set(this.branchName(originOid) || this.originBranchName());
    }

    const destinationOid = this.destinationBranchOid();
    if (destinationOid && destinationOid !== originOid) {
      this.destinationBranchName.set(this.branchName(destinationOid) || this.destinationBranchName());
    } else if (destinationOid === originOid && originOid) {
      this.clearDestination();
    }
  }

  /**
   * Subscribes to the search box so only the latest term is resolved.
   */
  private subscribeToSearch(): void {
    this.searchControl.controls.search.valueChanges
      .pipe(
        map((value) => value.trim()),
        debounceTime(PRODUCT_TRANSFERS_CONSTANTS.SEARCH.DEBOUNCE_MS),
        switchMap((term) => this.resolveSearch(term)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  /**
   * Resolves a search term into an immediate barcode match or name matches.
   *
   * @param term Search term.
   * @returns Observable that completes once the UI state is updated.
   */
  private resolveSearch(term: string): Observable<void> {
    if (!term || !this.canAddProducts()) {
      this.clearSearchState();
      return of(void 0);
    }

    this.searchResults.set([]);
    this.noSearchResults.set(false);
    this.isSearching.set(true);

    return this.findBarcodeProduct(term).pipe(
      switchMap((product) => {
        if (product) {
          this.addProduct(product);
          this.isSearching.set(false);
          return of(void 0);
        }
        return this.loadNameMatches(term);
      })
    );
  }

  /**
   * Looks up an exact barcode match, without falling back to the product code.
   *
   * @param term Search term.
   * @returns Observable with the matching product, or null when none exists.
   */
  private findBarcodeProduct(term: string): Observable<Product | null> {
    return this.productsService
      .getProductByBarcode(term, this.companyOid() ?? undefined)
      .pipe(
        map((response) => response.data ?? null),
        catchError(() => of(null))
      );
  }

  /**
   * Loads up to three products whose name matches the term.
   *
   * @param term Search term.
   * @returns Observable that completes once the results are rendered.
   */
  private loadNameMatches(term: string): Observable<void> {
    return this.productsService
      .getProductsByName(
        term,
        this.companyOid() ?? undefined,
        PRODUCT_TRANSFERS_CONSTANTS.SEARCH.MAX_NAME_RESULTS
      )
      .pipe(
        map((response) => {
          const results = response.data ?? [];
          this.searchResults.set(results);
          this.noSearchResults.set(results.length === 0);
          this.isSearching.set(false);
          return void 0;
        }),
        catchError(() => {
          this.searchResults.set([]);
          this.noSearchResults.set(true);
          this.isSearching.set(false);
          this.notifications.error(
            this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_LOADING_PRODUCTS)
          );
          return of(void 0);
        })
      );
  }

  /**
   * Stock of a suggested product in the branch that sends the transfer.
   *
   * @param product Suggested product.
   * @returns Quantity held by the user's or selected origin branch, or zero.
   */
  originBranchStock(product: Product): number {
    const originOid = this.originBranchOid();
    if (!originOid) {
      return 0;
    }

    return product.branches?.find((branch) => branch.branchOid === originOid)?.quantity ?? 0;
  }

  /**
   * Adds a name-search result to the transfer.
   *
   * @param product Selected product.
   */
  selectSearchResult(product: Product): void {
    this.addProduct(product);
  }

  /**
   * Adds a product using the currently pending quantity.
   *
   * <p>Repeating a product merges its quantity instead of creating a duplicate
   * line, which the backend rejects for the same product and route.</p>
   *
   * @param product Product to transfer.
   */
  addProduct(product: Product): void {
    const context = this.resolveLineContext();
    if (!context) {
      return;
    }

    const line = this.buildLine(product, context);
    if (!line) {
      return;
    }

    this.mergeLine(line);
    this.resetProductEntry();
  }

  /**
   * Validates the quantity and branch pair shared by the new line.
   *
   * @returns Route context, or null when product entry is not possible.
   */
  private resolveLineContext(): TransferLineContext | null {
    const quantity = this.resolvePendingQuantity();
    const originOid = this.originBranchOid();
    const destinationOid = this.destinationBranchOid();

    if (quantity <= 0 || !originOid || !destinationOid) {
      return null;
    }

    return { quantity, originOid, destinationOid };
  }

  /**
   * Resolves the unit and snapshots the route into a new draft line.
   *
   * @param product Product to transfer.
   * @param context Validated quantity and branch pair.
   * @returns Draft line, or null when no active unit is available.
   */
  private buildLine(product: Product, context: TransferLineContext): ProductTransferLineDraft | null {
    const unit = resolveTransferUnit(product, this.units());
    if (!unit) {
      this.notifications.error(
        this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_LOADING_UNITS)
      );
      return null;
    }

    return {
      product,
      quantity: context.quantity,
      unitOfMeasureOid: unit.oid,
      unitOfMeasureName: unit.name,
      originBranchOid: context.originOid,
      originBranchName: this.originBranchName(),
      destinationBranchOid: context.destinationOid,
      destinationBranchName: this.destinationBranchName()
    };
  }

  /**
   * Appends a line or adds its quantity to the existing product line.
   *
   * @param line Draft line to include in the transfer.
   */
  private mergeLine(line: ProductTransferLineDraft): void {
    const existingIndex = this.lines().findIndex((current) => current.product.id === line.product.id);
    if (existingIndex < 0) {
      this.lines.update((lines) => [...lines, line]);
      return;
    }

    this.lines.update((lines) =>
      lines.map((current, index) =>
        index === existingIndex
          ? { ...current, quantity: current.quantity + line.quantity }
          : current
      )
    );
  }

  /**
   * Restores the entry controls after a product has been added.
   */
  private resetProductEntry(): void {
    this.quantityControl.setValue(PRODUCT_TRANSFERS_CONSTANTS.QUANTITY.DEFAULT);
    this.clearSearchInput();
  }

  /**
   * Reads a positive integer from the quantity field.
   *
   * @returns Pending quantity, or zero when the field is invalid.
   */
  private resolvePendingQuantity(): number {
    const quantity = this.normalizeQuantity(this.quantityControl.value, 0);
    if (quantity < PRODUCT_TRANSFERS_CONSTANTS.QUANTITY.MIN) {
      this.quantityControl.markAsTouched();
      return 0;
    }
    return quantity;
  }

  /**
   * Converts a numeric input into a positive integer, or its fallback.
   *
   * @param value Raw numeric value.
   * @param fallback Value returned when the input is not a positive number.
   * @returns Positive integer, or the fallback.
   */
  private normalizeQuantity(value: number, fallback: number): number {
    return Number.isFinite(value) && value >= PRODUCT_TRANSFERS_CONSTANTS.QUANTITY.MIN
      ? Math.floor(value)
      : fallback;
  }

  /**
   * Updates the quantity of one line.
   *
   * @param index Line position.
   * @param value Quantity entered in the numeric input.
   */
  onQuantityChange(index: number, value: number): void {
    const quantity = this.normalizeQuantity(value, PRODUCT_TRANSFERS_CONSTANTS.QUANTITY.DEFAULT);

    this.lines.update((lines) =>
      lines.map((line, position) => (position === index ? { ...line, quantity } : line))
    );
  }

  /**
   * Removes one product from the transfer.
   *
   * @param index Line position.
   */
  removeLine(index: number): void {
    this.lines.update((lines) => lines.filter((_, position) => position !== index));
  }

  /**
   * Clears the search box and its pending suggestions without retriggering a
   * lookup, so the result list never lingers after a product is added.
   */
  private clearSearchInput(): void {
    this.searchControl.controls.search.setValue('', { emitEvent: false });
    this.clearSearchState();
  }

  /**
   * Clears search results and spinner state.
   */
  private clearSearchState(): void {
    this.searchResults.set([]);
    this.noSearchResults.set(false);
    this.isSearching.set(false);
  }

  /**
   * Opens the transfer warning and submits only after confirmation.
   */
  onTransfer(): void {
    if (!this.canSubmit()) {
      return;
    }

    const dialogRef = openConfirmationDialog(this.dialog, {
      titleKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.CONFIRM.TITLE,
      messageKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.CONFIRM.MESSAGE,
      cancelKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.CONFIRM.CANCEL,
      confirmKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.CONFIRM.CONFIRM,
      messageParams: { branch: this.destinationBranchName() }
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.saveTransfer();
        }
      });
  }

  /**
   * Sends the create or update request using the exact backend payload shape.
   */
  private saveTransfer(): void {
    this.isSaving.set(true);
    this.buildSaveRequest()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.handleSaveSuccess(),
        error: (error: unknown) => this.handleSaveError(error)
      });
  }

  /**
   * Chooses the create or update use case for the current form model.
   *
   * @returns Observable resolving the saved transfer.
   */
  private buildSaveRequest(): Observable<ApiResponse<ProductTransfer>> {
    const model = this.buildFormModel();
    const companyOid = this.companyOid() ?? undefined;

    return this.isEdit && this.transferId
      ? this.productTransfersService.updateTransfer(
          this.transferId,
          toUpdateProductTransferRequest(model),
          companyOid
        )
      : this.productTransfersService.createTransfer(toCreateProductTransferRequest(model));
  }

  /**
   * Projects the current lines into the backend form model.
   *
   * @returns Company scope and draft lines of the transfer.
   */
  private buildFormModel(): ProductTransferFormModel {
    return {
      companyOid: this.companyOid() ?? undefined,
      lines: this.lines()
    };
  }

  /**
   * Notifies the saved transfer and resets or leaves the form as appropriate.
   */
  private handleSaveSuccess(): void {
    this.isSaving.set(false);
    this.notifications.success(this.i18nService.translate(this.successMessageKey()));

    if (this.isEdit) {
      this.goBackToList();
      return;
    }

    // Keep the resolved company and route so the operator can immediately
    // assemble another transfer without reloading any catalog.
    this.clearTransfer();
    this.focusSearch();
  }

  /**
   * Notifies a failed save with the operation specific fallback message.
   *
   * @param error Error returned by the backend.
   */
  private handleSaveError(error: unknown): void {
    this.isSaving.set(false);
    this.notifications.error(
      extractApiErrorMessage(error, this.i18nService.translate(this.errorMessageKey()))
    );
  }

  /**
   * @returns Translation key for a successful create or update.
   */
  private successMessageKey(): string {
    return this.isEdit
      ? PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.UPDATED
      : PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.CREATED;
  }

  /**
   * @returns Translation key for a failed create or update.
   */
  private errorMessageKey(): string {
    return this.isEdit
      ? PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_UPDATING
      : PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_CREATING;
  }

  /**
   * Returns to the transfer list.
   */
  private goBackToList(): void {
    this.router.navigate([PRODUCT_TRANSFERS_CONSTANTS.ROUTE]);
  }

  /**
   * Focuses the product search after the current view has settled.
   */
  private focusSearch(): void {
    setTimeout(() => this.searchInput()?.nativeElement.focus());
  }

  /**
   * Opens the cancel confirmation and returns to the list after confirmation.
   */
  onCancel(): void {
    const dialogRef = openConfirmationDialog(this.dialog, {
      titleKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.CANCEL.TITLE,
      messageKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.CANCEL.MESSAGE,
      cancelKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.CANCEL.KEEP,
      confirmKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.CANCEL.DISCARD
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.goBackToList();
        }
      });
  }

  /**
   * Enables or disables product entry from the company and route state.
   */
  private syncEntryControls(): void {
    if (this.canAddProducts()) {
      this.searchControl.controls.search.enable({ emitEvent: false });
      this.quantityControl.enable({ emitEvent: false });
      return;
    }

    this.searchControl.controls.search.disable({ emitEvent: false });
    this.quantityControl.disable({ emitEvent: false });
  }

  /**
   * Clears the completed transfer content so another one can be assembled
   * while the company, branches and units stay loaded.
   */
  private clearTransfer(): void {
    this.lines.set([]);
    this.clearSearchInput();
    this.quantityControl.setValue(PRODUCT_TRANSFERS_CONSTANTS.QUANTITY.DEFAULT);
    this.syncEntryControls();
  }

  /**
   * Clears the in-progress transfer after a company change.
   */
  private resetForm(): void {
    this.branches.set([]);
    this.units.set([]);
    this.lines.set([]);
    this.clearSearchInput();
    this.hasNoBranches.set(false);
    this.quantityControl.setValue(PRODUCT_TRANSFERS_CONSTANTS.QUANTITY.DEFAULT);

    if (!this.isOriginLocked) {
      this.originBranchOid.set(null);
      this.originBranchName.set('');
    }
    this.clearDestination();
    this.syncEntryControls();
  }
}
