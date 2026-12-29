import {
  AfterViewInit,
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
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableModule } from '@angular/material/table';
import { Router } from '@angular/router';
import { Observable, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '@core/auth/auth.service';
import { BranchesService } from '@core/application/branches/branches.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { DealsService } from '@core/application/deals/deals.service';
import { CreateSaleRequest } from '@core/application/dto/create-sale-request.dto';
import { NotificationService } from '@core/application/notifications/notification.service';
import { PaymentMethodsService } from '@core/application/payment-methods/payment-methods.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { ProductsService } from '@core/application/products/products.service';
import { SalesService } from '@core/application/sales/sales.service';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { Branch } from '@core/domain/models/branch.model';
import { Company } from '@core/domain/models/company.model';
import { Deal } from '@core/domain/models/deal.model';
import { PaymentMethod } from '@core/domain/models/payment-method.model';
import { Product } from '@core/domain/models/product.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { I18nService } from '@core/i18n/i18n.service';
import { openConfirmationDialog } from '@shared/utils/dialog.utils';
import { formatCurrency as formatCurrencyUtil } from '@shared/utils/format.utils';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { SALES_CONSTANTS } from '@shared/constants/sales.constants';
import {
  buildOfferProductText,
  buildOfferTierTexts,
  buildPromotionText,
  calculateLineTotal,
  findApplicableOffer,
  roundMoney
} from '../sale-pricing.utils';

/**
 * A product line being assembled on the new sale page.
 */
export interface SaleLineDraft {
  readonly product: Product;
  readonly quantity: number;
  readonly unitOfMeasureOid: string;
  readonly unitOfMeasureName: string;
  readonly offers: readonly Deal[];
  readonly partialPrice: number;
}

/**
 * New sale page.
 *
 * <p>Products are added through a single search box: a barcode or code match
 * is added immediately, while a name match offers the closest products for the
 * operator to pick. The quantity field only affects the next product added;
 * adding an already present product increases its quantity and recalculates
 * the partial price, applying the best offer tier reached. Each line's arrows
 * step its quantity up or down with the same recalculation, removing the line
 * when its quantity reaches zero.</p>
 */
@Component({
  selector: 'app-new-sale',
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
    MatSlideToggleModule,
    MatTableModule
  ],
  templateUrl: './new-sale.component.html',
  styleUrls: ['./new-sale.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NewSaleComponent implements OnInit, AfterViewInit {
  private readonly authService = inject(AuthService);
  private readonly productsService = inject(ProductsService);
  private readonly salesService = inject(SalesService);
  private readonly dealsService = inject(DealsService);
  private readonly companiesService = inject(CompaniesService);
  private readonly branchesService = inject(BranchesService);
  private readonly paymentMethodsService = inject(PaymentMethodsService);
  private readonly companySelection = inject(CompanySelectionService);
  private readonly unitOfMeasureCatalog = inject(UnitOfMeasureCatalogService);
  private readonly permissionService = inject(PermissionService);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  readonly i18nService = inject(I18nService);

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly offersCache = new Map<string, readonly Deal[]>();
  private sessionBranchOid: string | null = null;

  readonly lines = signal<SaleLineDraft[]>([]);
  readonly units = signal<readonly UnitOfMeasure[]>([]);
  readonly companies = signal<Company[]>([]);
  readonly branches = signal<Branch[]>([]);
  readonly branchOid = signal<string | null>(null);
  readonly isBranchLocked = signal<boolean>(false);
  readonly companyOid = signal<string | null>(this.companySelection.companyOid());
  readonly searchResults = signal<Product[]>([]);
  readonly isSearching = signal<boolean>(false);
  readonly noSearchResults = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly paymentMethods = signal<readonly PaymentMethod[]>([]);
  readonly selectedPaymentMethodOids = signal<readonly string[]>([]);
  readonly paymentAmounts = signal<Record<string, number>>({});

  readonly displayedColumns = GENERAL_CONSTANTS.TABLE_COLUMNS.SALE;

  readonly searchControl = this.fb.nonNullable.group({ search: '' });
  readonly quantityControl = this.fb.nonNullable.control(1, [Validators.required, Validators.min(1)]);

  readonly total = computed(() =>
    roundMoney(this.lines().reduce((sum, line) => sum + line.partialPrice, 0))
  );

  /** Selected payment methods, kept in the order of the loaded catalog. */
  readonly selectedPaymentMethods = computed(() =>
    this.paymentMethods().filter((pm) => this.selectedPaymentMethodOids().includes(pm.id))
  );

  /** Sum of the amounts assigned to the selected payment methods. */
  readonly paymentAmountsTotal = computed(() =>
    roundMoney(
      this.selectedPaymentMethods().reduce(
        (sum, pm) => sum + this.paymentAmountFor(pm.id),
        0
      )
    )
  );

  /** Whether the assigned amounts add up to the sale total. */
  readonly paymentAmountsMatch = computed(
    () =>
      this.selectedPaymentMethodOids().length === 0 ||
      Math.abs(this.paymentAmountsTotal() - this.total()) <= 0.01
  );

  /** Whether the operator must fix the amounts before saving. */
  readonly paymentAmountsInvalid = computed(
    () => this.selectedPaymentMethodOids().length > 0 && !this.paymentAmountsMatch()
  );

  /**
   * Name of the branch locked by the session claim, resolved against the
   * loaded catalog. Falls back to a dash while the catalog is unresolved.
   */
  readonly lockedBranchName = computed(
    () => this.branches().find((branch) => branch.id === this.branchOid())?.name ?? '—'
  );

  /**
   * Whether the session may choose the owning company.
   *
   * Only a root session sees the selector: it carries no company claim, so the
   * company has to be picked explicitly. Every other session is already scoped
   * to its own company by the backend.
   */
  readonly canSelectCompany = this.permissionService.isRoot();

  /**
   * Initializes the page: loads companies for a root session and the active
   * units used to resolve each product's unit of measure.
   */
  ngOnInit(): void {
    this.applySessionBranch();

    if (this.canSelectCompany) {
      this.loadCompanies();
    }

    if (!this.canSelectCompany || this.companyOid()) {
      this.loadUnits();
      this.loadBranches();
      this.loadPaymentMethods();
    }

    this.subscribeToSearch();
    this.syncEntryControls();
  }

  /**
   * Preselects and locks the branch carried by the session token.
   *
   * <p>A session whose JWT includes a {@code branchOid} claim is already tied
   * to a branch, so the selector is rendered disabled with that value. Sessions
   * without the claim keep the selector editable and must pick a branch
   * before products can be added.</p>
   */
  private applySessionBranch(): void {
    const sessionBranchOid = this.authService.getBranchOid();
    if (!sessionBranchOid) {
      return;
    }

    this.sessionBranchOid = sessionBranchOid;
    this.branchOid.set(sessionBranchOid);
    this.isBranchLocked.set(true);
  }

  /**
   * Focuses the search box once the view is ready.
   */
  ngAfterViewInit(): void {
    this.searchInput()?.nativeElement.focus();
  }

  /**
   * Loads the active, non-deleted companies available to a root session.
   */
  private loadCompanies(): void {
    this.companiesService.getActiveCompanies().subscribe({
      next: (response: ApiResponse<Company[]>) => {
        this.companies.set(response.data ?? []);
      },
      error: () => {
        this.notifications.error(this.i18nService.translate('sales.errorLoadingCompanies'));
      }
    });
  }

  /**
   * Loads the active units of measure used to resolve product units.
   */
  private loadUnits(): void {
    this.unitOfMeasureCatalog
      .getActiveUnits(this.companyOid() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (units) => {
          this.units.set(units);
        },
        error: () => {
          this.units.set([]);
          this.notifications.error(this.i18nService.translate('sales.errorLoadingUnits'));
        }
      });
  }

  /**
   * Loads the active, non-deleted branches of the resolved company.
   *
   * <p>For a session already tied to a company the backend resolves it from
   * the token, so no company identifier is sent. A root session only reaches
   * this point once a company has been picked.</p>
   */
  private loadBranches(): void {
    this.branchesService
      .getActiveBranches(this.companyOid() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.branches.set(response.data ?? []);
          this.syncEntryControls();
        },
        error: () => {
          this.branches.set([]);
          this.syncEntryControls();
          this.notifications.error(this.i18nService.translate('sales.errorLoadingBranches'));
        }
      });
  }

  /**
   * Loads the active, non-deleted payment methods available for the sale.
   *
   * <p>The backend restricts the query to active, non-deleted methods, so the
   * selector does not filter by state itself. When a default method is present,
   * it is preselected and receives the full current total so the operator can
   * save without extra clicks.</p>
   */
  private loadPaymentMethods(): void {
    this.paymentMethodsService
      .getActivePaymentMethods(this.companyOid() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const methods = response.data ?? [];
          this.paymentMethods.set(methods);

          const defaultMethod = methods.find((pm) => pm.isDefault === true);
          if (defaultMethod) {
            // Preselect only the first default defensively (legacy data may
            // contain several). resetSale() clears selection before a company
            // change reloads the catalog, so this does not override manual picks.
            this.selectedPaymentMethodOids.set([defaultMethod.id]);
            this.redistributePaymentAmounts();
          }
        },
        error: () => {
          this.paymentMethods.set([]);
          this.notifications.error(this.i18nService.translate('sales.errorLoadingPaymentMethods'));
        }
      });
  }

  /**
   * Handles a branch selection for the sale being assembled.
   *
   * @param branchOid Selected branch identifier, or null to clear it.
   */
  onBranchSelected(branchOid: string | null): void {
    this.branchOid.set(branchOid);
    this.syncEntryControls();
  }

  /**
   * Handles a company selection and restarts the in-progress sale.
   *
   * @param companyOid Selected company identifier, or an empty value to clear.
   */
  onCompanySelected(companyOid: string | null): void {
    this.companyOid.set(companyOid);
    this.companySelection.select(companyOid);
    this.branchOid.set(this.sessionBranchOid);
    this.branches.set([]);
    this.paymentMethods.set([]);
    this.resetSale();
    this.syncEntryControls();
    if (companyOid) {
      this.loadUnits();
      this.loadBranches();
      this.loadPaymentMethods();
      // The search box only renders once a company is picked, so it can only
      // receive focus after the next change detection pass.
      setTimeout(() => this.searchInput()?.nativeElement.focus());
    }
  }

  /**
   * Subscribes to the search box so every keystroke resolves a product.
   *
   * <p>The term is debounced and only the latest request is kept: an exact
   * barcode or code match is added to the sale automatically, otherwise the
   * closest name matches are offered.</p>
   */
  private subscribeToSearch(): void {
    this.searchControl.controls.search.valueChanges
      .pipe(
        map((value) => value.trim()),
        debounceTime(SALES_CONSTANTS.SEARCH.DEBOUNCE_MS),
        switchMap((term) => this.resolveSearch(term)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  /**
   * Resolves a term into a sale product or a list of name matches.
   *
   * @param term Search term.
   * @returns Observable that completes once the UI state is updated.
   */
  private resolveSearch(term: string): Observable<void> {
    if (!term) {
      this.searchResults.set([]);
      this.noSearchResults.set(false);
      this.isSearching.set(false);
      return of(void 0);
    }

    this.searchResults.set([]);
    this.noSearchResults.set(false);
    this.isSearching.set(true);

    return this.findExactProduct(term).pipe(
      switchMap((product) => {
        if (product) {
          this.addProduct(product);
          this.clearSearchInput();
          this.isSearching.set(false);
          return of(void 0);
        }

        return this.loadNameMatches(term);
      })
    );
  }

  /**
   * Looks up an exact barcode match, falling back to the product code.
   *
   * <p>Sales lookups request only products with stock greater than zero in the
   * selected branch, so out-of-stock products are never added to a sale.</p>
   *
   * @param term Search term.
   * @returns Observable with the matching product, or null when none exists.
   */
  private findExactProduct(term: string): Observable<Product | null> {
    const options = { onlyWithStock: true, branchOid: this.branchOid() ?? undefined };
    return this.productsService
      .getProductByBarcode(term, this.companyOid() ?? undefined, options)
      .pipe(
        map((response) => response.data ?? null),
        catchError(() =>
          this.productsService.getProductByCode(term, this.companyOid() ?? undefined, options).pipe(
            map((response) => response.data ?? null),
            catchError(() => of(null))
          )
        )
      );
  }

  /**
   * Loads the closest name matches for a search term.
   *
   * @param term Search term.
   * @returns Observable that completes once the results are rendered.
   */
  private loadNameMatches(term: string): Observable<void> {
    return this.productsService
      .getProductsByName(
        term,
        this.companyOid() ?? undefined,
        SALES_CONSTANTS.SEARCH.MAX_NAME_RESULTS,
        { onlyWithStock: true, branchOid: this.branchOid() ?? undefined }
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
          this.notifications.error(this.i18nService.translate('sales.errorLoadingProducts'));
          return of(void 0);
        })
      );
  }

  /**
   * Adds a picked name match to the sale.
   *
   * @param product Selected product.
   */
  selectSearchResult(product: Product): void {
    this.addProduct(product);
    this.searchResults.set([]);
    this.noSearchResults.set(false);
    this.clearSearchInput();
  }

  /**
   * Adds a product to the sale using the pending quantity.
   *
   * <p>A repeated product merges into the existing line, increasing its
   * quantity and recalculating the partial price with the offers reached.</p>
   *
   * @param product Product to add.
   */
  addProduct(product: Product): void {
    const quantity = this.resolvePendingQuantity();

    if (quantity <= 0) {
      return;
    }

    this.ensureOffers(product)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((offers) => {
        const line = this.buildLine(product, quantity, offers);
        const existingIndex = this.lines().findIndex((current) => current.product.id === product.id);

        if (existingIndex >= 0) {
          const current = this.lines()[existingIndex];
          const updated = this.buildLine(product, current.quantity + quantity, offers);
          this.lines.update((lines) =>
            lines.map((item, index) => (index === existingIndex ? updated : item))
          );
        } else {
          this.lines.update((lines) => [...lines, line]);
        }

        this.quantityControl.setValue(1);
        // The total changed, so previously assigned amounts are redistributed.
        // This intentionally overwrites manual edits made before adding a product.
        this.redistributePaymentAmounts();
      });
  }

  /**
   * Increases a sale line quantity by one step.
   *
   * <p>Partial price, applied offer tier and payment amounts are recalculated
   * the same way as when adding units of an already present product.</p>
   *
   * @param productOid Identifier of the product whose line is increased.
   */
  increaseQuantity(productOid: string): void {
    this.changeLineQuantity(productOid, SALES_CONSTANTS.QUANTITY.STEP);
  }

  /**
   * Decreases a sale line quantity by one step.
   *
   * <p>Partial price, applied offer tier and payment amounts are recalculated.
   * Reaching zero removes the product from the sale.</p>
   *
   * @param productOid Identifier of the product whose line is decreased.
   */
  decreaseQuantity(productOid: string): void {
    this.changeLineQuantity(productOid, -SALES_CONSTANTS.QUANTITY.STEP);
  }

  /**
   * Applies a quantity delta to a line and synchronizes derived sale state.
   *
   * @param productOid Identifier of the target product.
   * @param delta Quantity variation to apply.
   */
  private changeLineQuantity(productOid: string, delta: number): void {
    const current = this.lines().find((line) => line.product.id === productOid);

    if (!current || this.isSaving()) {
      return;
    }

    const nextQuantity = current.quantity + delta;
    const nextLines =
      nextQuantity <= SALES_CONSTANTS.QUANTITY.REMOVE_AT
        ? this.lines().filter((line) => line.product.id !== productOid)
        : this.lines().map((line) =>
            line.product.id === productOid
              ? this.buildLine(line.product, nextQuantity, line.offers)
              : line
          );

    this.lines.set(nextLines);
    this.redistributePaymentAmounts();
  }

  /**
   * Resolves the offers of a product, caching the result per product.
   *
   * <p>A missing or failing offer lookup is treated as "no offers" so a deal
   * problem never blocks the sale.</p>
   *
   * @param product Product whose offers are needed.
   * @returns Observable with the product offers.
   */
  private ensureOffers(product: Product): Observable<readonly Deal[]> {
    const cached = this.offersCache.get(product.id);

    if (cached) {
      return of(cached);
    }

    return this.dealsService
      .getOffersByProduct(product.id, this.companyOid() ?? undefined)
      .pipe(
        map((response) => {
          const offers = response.data ?? [];
          this.offersCache.set(product.id, offers);
          return offers;
        }),
        catchError(() => of([] as readonly Deal[]))
      );
  }

  /**
   * Builds a sale line from a product, quantity and its offers.
   *
   * @param product Product being sold.
   * @param quantity Sold quantity.
   * @param offers Offers available for the product.
   * @returns Sale line draft.
   */
  private buildLine(product: Product, quantity: number, offers: readonly Deal[]): SaleLineDraft {
    const unit = this.resolveUnit(product);

    return {
      product,
      quantity,
      unitOfMeasureOid: unit?.oid ?? '',
      unitOfMeasureName: unit?.name ?? '',
      offers,
      partialPrice: calculateLineTotal(product, offers, quantity)
    };
  }

  /**
   * Resolves the unit of measure used by a product line.
   *
   * <p>The product's own units are preferred; when the product declares none,
   * the company default unit is selected, falling back to the first active
   * unit. Pack units are excluded for products without a pack size because the
   * backend cannot convert them to base units.</p>
   *
   * @param product Product being sold.
   * @returns Unit identifier and name, or null when the catalog is empty.
   */
  private resolveUnit(product: Product): { oid: string; name: string } | null {
    const catalog = this.sellableUnits(product);
    const details = (product.unitOfMeasureDetails ?? []).filter(
      (detail) => catalog.some((unit) => unit.id === detail.oid)
    );

    const detail = details.find((item) => !item.isPack) ?? details[0];
    if (detail) {
      const match = catalog.find((unit) => unit.id === detail.oid);
      return { oid: detail.oid, name: match?.name ?? detail.name };
    }

    for (const oid of product.unitOfMeasures ?? []) {
      const match = catalog.find((unit) => unit.id === oid);
      if (match) {
        return { oid: match.id, name: match.name };
      }
    }

    const fallback = catalog.find((unit) => unit.isDefault) ?? catalog[0];
    return fallback ? { oid: fallback.id, name: fallback.name } : null;
  }

  /**
   * Returns the catalog units that can be sold for the given product.
   *
   * <p>Pack units are filtered out when the product has no pack size because
   * the backend cannot convert them to base units. When every catalog unit is
   * a pack the unfiltered catalog is kept so the line can still be resolved.</p>
   *
   * @param product Product being sold.
   * @returns Sellable unit of measure list.
   */
  private sellableUnits(product: Product): readonly UnitOfMeasure[] {
    const catalog = this.units();
    if (typeof product.packSize === 'number' && product.packSize > 0) {
      return catalog;
    }

    const sellable = catalog.filter((unit) => !unit.isPack);
    return sellable.length > 0 ? sellable : catalog;
  }

  /**
   * Resolves the quantity that the next added product will use.
   *
   * @returns A positive integer, or zero when the field is invalid.
   */
  private resolvePendingQuantity(): number {
    const value = Number(this.quantityControl.value);

    if (!Number.isFinite(value) || value <= 0) {
      this.quantityControl.markAsTouched();
      return 0;
    }

    return Math.floor(value);
  }

  /**
   * Returns the promotion label of the tier applied to a line.
   *
   * @param line Sale line.
   * @returns Promotion label or an empty string when no tier applies.
   */
  promotionFor(line: SaleLineDraft): string {
    const offer = findApplicableOffer(line.offers, line.quantity);
    const template = this.i18nService.translate('sales.promotionText');
    return offer ? buildPromotionText(template, offer) : '';
  }

  /**
   * Builds the offers box line of every product with offers.
   *
   * <p>Every tier of the product is shown, ordered by quantity ascending, so
   * the operator can see the full pricing progression instead of only the
   * highest tier.</p>
   *
   * @returns Offer descriptions.
   */
  offerTexts(): string[] {
    const productTemplate = this.i18nService.translate('sales.offerText');
    const tierTemplate = this.i18nService.translate('sales.offerTier');

    return this.lines()
      .filter((line) => line.offers.length > 0)
      .map((line) => buildOfferProductText(
        productTemplate,
        line.product.name,
        buildOfferTierTexts(tierTemplate, line.offers, line.unitOfMeasureName),
        SALES_CONSTANTS.OFFERS.TIER_SEPARATOR
      ));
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
   * Resolves the amount assigned to a payment method, defaulting to zero.
   *
   * @param oid Payment method identifier.
   * @returns Assigned amount, or zero when none is recorded.
   */
  paymentAmountFor(oid: string): number {
    return this.paymentAmounts()[oid] ?? 0;
  }

  /**
   * Whether the given payment method is selected for the sale.
   *
   * @param oid Payment method identifier.
   * @returns True when selected.
   */
  isSelected(oid: string): boolean {
    return this.selectedPaymentMethodOids().includes(oid);
  }

  /**
   * Selects or unselects a payment method, redistributing the amounts so they
   * always add up to the current total.
   *
   * @param oid Payment method identifier.
   * @param checked New toggle state.
   */
  togglePaymentMethod(oid: string, checked: boolean): void {
    if (checked === this.isSelected(oid)) {
      return;
    }

    const next = checked
      ? [...this.selectedPaymentMethodOids(), oid]
      : this.selectedPaymentMethodOids().filter((selected) => selected !== oid);

    this.selectedPaymentMethodOids.set(next);
    this.redistributePaymentAmounts();
  }

  /**
   * Assigns an amount manually to a payment method without redistributing the
   * others, so the operator's input is never overwritten while typing.
   *
   * @param oid Payment method identifier.
   * @param value Raw input value.
   */
  onPaymentAmountChange(oid: string, value: string | number): void {
    const parsed = Number(value);
    const amount = Number.isFinite(parsed) && parsed > 0 ? roundMoney(parsed) : 0;
    this.paymentAmounts.update((amounts) => ({ ...amounts, [oid]: amount }));
  }

  /**
   * Splits the sale total among the selected payment methods.
   *
   * <p>Every method gets the rounded quotient except the first one, which takes
   * the remainder so the sum is exactly the total even when the division has
   * decimals.</p>
   */
  redistributePaymentAmounts(): void {
    const oids = this.selectedPaymentMethodOids();

    if (oids.length === 0) {
      this.paymentAmounts.set({});
      return;
    }

    const total = this.total();
    if (oids.length === 1) {
      this.paymentAmounts.set({ [oids[0]]: roundMoney(total) });
      return;
    }

    const base = roundMoney(total / oids.length);
    const amounts: Record<string, number> = {};
    oids.forEach((oid, index) => {
      amounts[oid] = index === 0 ? roundMoney(total - base * (oids.length - 1)) : base;
    });
    this.paymentAmounts.set(amounts);
  }

  /**
   * Opens the cancel confirmation. Confirming clears the in-progress sale;
   * dismissing the dialog leaves it untouched.
   */
  onCancel(): void {
    const dialogRef = openConfirmationDialog(this.dialog, {
      titleKey: 'sales.cancelConfirmTitle',
      messageKey: 'sales.cancelConfirmMessage',
      cancelKey: 'sales.keepSale',
      confirmKey: 'sales.clearSale'
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.resetSale();
        }
      });
  }

  /**
   * Submits the sale, clears the page and returns to the history on success.
   */
  onSave(): void {
    if (this.isSaving() || this.lines().length === 0) {
      return;
    }

    const missingUnit = this.lines().find((line) => !line.unitOfMeasureOid);
    if (missingUnit) {
      this.notifications.error(this.i18nService.translate('sales.errorLoadingUnits'));
      return;
    }

    const totalCost = this.lines().reduce(
      (sum, line) => sum + line.product.unitRealCost * line.quantity,
      0
    );
    if (this.total() <= totalCost) {
      this.notifications.error(this.i18nService.translate('sales.saleWithoutProfit'));
      return;
    }

    if (this.selectedPaymentMethodOids().length > 0 && !this.paymentAmountsMatch()) {
      this.notifications.error(this.i18nService.translate('sales.paymentAmountMismatch'));
      return;
    }

    const paymentMethods = this.selectedPaymentMethods().map((pm) => ({
      oid: pm.id,
      name: pm.name,
      amount: this.paymentAmountFor(pm.id)
    }));

    const request: CreateSaleRequest = {
      products: this.lines().map((line) => ({
        productOid: line.product.id,
        quantity: line.quantity,
        unitOfMeasureOid: line.unitOfMeasureOid,
        partialPrice: line.partialPrice
      })),
      companyOid: this.companyOid() ?? undefined,
      branchOid: this.branchOid() ?? undefined,
      paymentMethods: paymentMethods.length > 0 ? paymentMethods : undefined
    };

    this.isSaving.set(true);
    this.salesService
      .createSale(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.notifications.success(this.i18nService.translate('sales.saleCreated'));
          this.resetSale();
          this.router.navigate(['/sales']);
        },
        error: (error) => {
          this.isSaving.set(false);
          this.notifications.error(
            extractApiErrorMessage(error, this.i18nService.translate('sales.errorCreatingSale'))
          );
        }
      });
  }

  /**
   * Enables or disables the product entry controls from the branch state.
   *
   * <p>While the company has branches and none is selected, the search box and
   * the quantity field stay disabled so no product can be added. A locked
   * session branch or a company without branches leaves them enabled.</p>
   */
  private syncEntryControls(): void {
    const blocked = this.branches().length > 0 && !this.branchOid();

    if (blocked) {
      this.searchControl.controls.search.disable({ emitEvent: false });
      this.quantityControl.disable({ emitEvent: false });
    } else {
      this.searchControl.controls.search.enable({ emitEvent: false });
      this.quantityControl.enable({ emitEvent: false });
    }
  }

  /**
   * Clears the in-progress sale.
   */
  private resetSale(): void {
    this.lines.set([]);
    this.selectedPaymentMethodOids.set([]);
    this.paymentAmounts.set({});
    this.searchResults.set([]);
    this.noSearchResults.set(false);
    this.quantityControl.setValue(1);
    this.clearSearchInput();
    this.offersCache.clear();
  }

  /**
   * Clears the search input.
   */
  private clearSearchInput(): void {
    this.searchControl.controls.search.setValue('');
  }

}
