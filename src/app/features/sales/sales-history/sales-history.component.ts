import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatNativeDateModule } from '@angular/material/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime } from 'rxjs';
import { CompaniesService } from '@core/application/companies/companies.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { BranchesService } from '@core/application/branches/branches.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { SalesService } from '@core/application/sales/sales.service';
import { SalePage, SalePageQuery } from '@core/application/dto/sale-page.dto';
import { CursorDirection } from '@core/application/dto/acquisition-page.dto';
import { Company } from '@core/domain/models/company.model';
import { Branch } from '@core/domain/models/branch.model';
import { Sale, SaleHistorySummary } from '@core/domain/models/sale.model';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionDirective } from '@shared/directives/permission.directive';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { formatCurrency as formatCurrencyUtil, formatDateISO } from '@shared/utils/format.utils';
import { SaleDetailDialogComponent, SaleDetailData } from '../sale-detail-dialog/sale-detail-dialog.component';
import { getProfitColorClass as getProfitColorClassUtil } from '../sales.utils';
import { SALES_HISTORY_CONSTANTS } from './sales-history.constants';

/** Empty summary shown until the backend responds. */
const EMPTY_SUMMARY: SaleHistorySummary = {
  totalSales: 0,
  totalRevenue: 0,
  totalCost: 0,
  grossProfit: 0,
  totalExpenses: 0,
  netProfit: 0
};

/**
 * Sales history page component.
 *
 * <p>Lists the sales of the selected date range with only the product count,
 * final price, date and a details action. Cost and profit are never exposed in
 * the UI. The product search, sorting and pagination are all resolved by the
 * backend so only the visible page travels over the wire.</p>
 */
@Component({
  selector: 'app-sales-history',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatNativeDateModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    PermissionDirective
  ],
  templateUrl: './sales-history.component.html',
  styleUrls: ['./sales-history.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SalesHistoryComponent implements OnInit {
  readonly sales = signal<Sale[]>([]);
  readonly hasNext = signal<boolean>(false);
  readonly hasPrevious = signal<boolean>(false);
  readonly summary = signal<SaleHistorySummary>(EMPTY_SUMMARY);
  readonly searchTerm = signal<string>('');
  readonly isLoading = signal<boolean>(false);
  readonly pageSize = signal<number>(SALES_HISTORY_CONSTANTS.PAGINATION.DEFAULT_PAGE_SIZE);
  readonly pageSizeOptions = SALES_HISTORY_CONSTANTS.PAGINATION.PAGE_SIZE_OPTIONS;
  readonly companies = signal<Company[]>([]);
  readonly companyOid = signal<string | null>(null);
  readonly branches = signal<Branch[]>([]);
  readonly branchOid = signal<string | null>(null);
  readonly branchesLoaded = signal<boolean>(false);
  readonly branchSelection = SALES_HISTORY_CONSTANTS.BRANCH_SELECTION;

  private readonly permissionService = inject(PermissionService);
  private readonly salesService = inject(SalesService);
  private readonly companiesService = inject(CompaniesService);
  private readonly branchesService = inject(BranchesService);
  private readonly companySelection = inject(CompanySelectionService);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly i18nService = inject(I18nService);

  readonly dateRangeForm: FormGroup;
  readonly searchControl: FormGroup;

  /**
   * Whether the session may choose the owning company.
   *
   * Only a root session sees the selector: it carries no company claim, so the
   * company has to be picked explicitly. Every other session is already scoped
   * to its own company by the backend and must not choose another one.
   */
  readonly canSelectCompany = this.permissionService.isRoot();

  /**
   * Whether the session sees and queries by the branch selector.
   *
   * Admin and root sessions pick a branch from the company's active branches.
   * Any other session never sees the selector nor sends {@code branchOid}: the
   * backend falls back to the token branch (or company-wide when absent).
   */
  readonly canSelectBranch = this.permissionService.isAdminOrRoot();

  readonly hasCompanyScope = computed(() => !this.canSelectCompany || !!this.companyOid());
  readonly isBranchReady = computed(
    () =>
      !this.canSelectBranch ||
      (this.branchesLoaded() &&
        (this.branches().length === GENERAL_CONSTANTS.NUMBERS.ZERO || !!this.branchOid()))
  );
  readonly hasSelectedScope = computed(() => this.hasCompanyScope() && this.isBranchReady());

  private nextCursor: string | null = null;
  private previousCursor: string | null = null;
  private pendingCursor: string | null = null;
  private pendingDirection: CursorDirection = 'next';
  private branchRequestGeneration = 0;

  constructor() {
    const today = new Date();
    this.dateRangeForm = this.fb.group({
      startDate: [today, Validators.required],
      endDate: [today, Validators.required]
    });

    this.searchControl = this.fb.group({
      search: ['']
    });
  }

  /**
   * Initializes the component.
   *
   * <p>The history inherits the company picked on the sales page. Root sessions
   * also need an explicit company before querying branches or sales. Admin and
   * root sessions load the active branches first and only query sales once the
   * branch scope is resolved; any other session loads immediately without a
   * branch parameter. The product search is debounced and always restarts from
   * the first page.</p>
   */
  ngOnInit(): void {
    this.companyOid.set(this.companySelection.companyOid());

    if (this.canSelectCompany) {
      this.loadCompanies();
    }

    if (this.canSelectBranch) {
      this.loadBranches();
    } else {
      this.loadSales();
    }

    this.searchControl.get('search')?.valueChanges
      .pipe(
        debounceTime(SALES_HISTORY_CONSTANTS.SEARCH.DEBOUNCE_MS),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((value: string | null) => {
        this.searchTerm.set(value?.trim() ?? '');
        this.reloadFromFirstPage();
      });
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
   * Loads the active branches of the current company scope and resolves the
   * initial branch selection.
   *
   * <p>Exactly one branch is auto-selected; zero branches trigger an immediate
   * search without {@code branchOid}; two or more branches wait for an explicit
   * selection. Stale responses from a previous company are ignored.</p>
   */
  private loadBranches(): void {
    const generation = ++this.branchRequestGeneration;
    this.resetBranches();
    this.clearResults();

    if (!this.hasCompanyScope()) {
      return;
    }

    const companyOid = this.canSelectCompany ? (this.companyOid() ?? undefined) : undefined;
    this.branchesService
      .getActiveBranches(companyOid)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: ApiResponse<Branch[]>) => this.onBranchesLoaded(response.data ?? [], generation),
        error: () => this.onBranchesLoadError(generation)
      });
  }

  /**
   * Applies freshly loaded branches if the request is still current, selects
   * the only branch when there is exactly one, and reloads the first page.
   *
   * @param branches Active branches returned by the backend.
   * @param generation Generation of the request that produced them.
   */
  private onBranchesLoaded(branches: Branch[], generation: number): void {
    if (this.isStaleBranchRequest(generation)) {
      return;
    }

    this.branches.set(branches);
    this.branchesLoaded.set(true);
    this.autoSelectSingleBranch(branches);
    this.reloadFromFirstPage();
  }

  /**
   * Handles a branch catalog load failure without falling back to company-wide sales.
   *
   * @param generation Generation of the failed request.
   */
  private onBranchesLoadError(generation: number): void {
    if (this.isStaleBranchRequest(generation)) {
      return;
    }

    this.notifications.error(this.i18nService.translate('sales.errorLoadingBranches'));
    this.resetBranches();
  }

  /**
   * Selects the branch by default when the company has exactly one.
   *
   * @param branches Active branches of the current company.
   */
  private autoSelectSingleBranch(branches: Branch[]): void {
    if (branches.length === GENERAL_CONSTANTS.NUMBERS.ONE) {
      this.branchOid.set(branches[0].id);
    }
  }

  /**
   * Resets the branch list, selection and loaded flag.
   */
  private resetBranches(): void {
    this.branches.set([]);
    this.branchOid.set(null);
    this.branchesLoaded.set(false);
  }

  /**
   * Whether a branch response belongs to an outdated company scope.
   *
   * @param generation Generation of the request being handled.
   * @returns True when a newer branch request superseded it.
   */
  private isStaleBranchRequest(generation: number): boolean {
    return generation !== this.branchRequestGeneration;
  }

  /**
   * Handles a branch selection (branch id, all-branches option or without-branch
   * option) and reloads the history for that scope.
   *
   * @param branchOid Selected branch identifier or scope option, or empty to clear.
   */
  onBranchSelected(branchOid: string | null): void {
    this.branchOid.set(branchOid?.trim() || null);
    this.reloadFromFirstPage();
  }

  /**
   * Handles a company selection, reloads its branches and restarts the history.
   *
   * @param companyOid Selected company identifier, or an empty value to clear.
   */
  onCompanySelected(companyOid: string | null): void {
    const normalizedCompanyOid = companyOid?.trim() || null;
    this.companyOid.set(normalizedCompanyOid);
    this.companySelection.select(normalizedCompanyOid);

    if (this.canSelectBranch) {
      this.loadBranches();
    } else {
      this.reloadFromFirstPage();
    }
  }

  /**
   * Loads the requested page of sales for the selected date range.
   *
   * <p>The product filter, sorting and pagination are all resolved server-side,
   * so every page turn or search batch issues a new request. The summary is
   * loaded for the full range, unaffected by the product filter.</p>
   */
  public loadSales(): void {
    if (this.dateRangeForm.invalid) {
      return;
    }

    if (!this.hasSelectedScope()) {
      this.clearResults();
      return;
    }

    this.isLoading.set(true);
    const startDate = this.dateRangeForm.get('startDate')?.value;
    const endDate = this.dateRangeForm.get('endDate')?.value;

    const formattedStartDate = this.getFormattedDate(
      startDate,
      SALES_HISTORY_CONSTANTS.DATE.DEFAULT_START_TIME
    );
    const formattedEndDate = this.getFormattedDate(
      endDate,
      SALES_HISTORY_CONSTANTS.DATE.DEFAULT_END_TIME
    );

    this.loadSummary(formattedStartDate, formattedEndDate);

    const term = this.searchTerm().trim();
    const query: SalePageQuery = {
      companyOid: this.companyOid() ?? undefined,
      branchOid: this.selectedBranchOid(),
      allBranches: this.isAllBranchesSelected(),
      withoutBranch: this.isWithoutBranchSelected(),
      startDate: formattedStartDate,
      endDate: formattedEndDate,
      productName: term || undefined,
      sortBy: SALES_HISTORY_CONSTANTS.SORT.DEFAULT_SORT_BY,
      sortDirection: SALES_HISTORY_CONSTANTS.SORT.DEFAULT_SORT_DIRECTION,
      cursor: this.pendingCursor ?? undefined,
      direction: this.pendingDirection,
      size: this.pageSize()
    };

    this.salesService.getSalesHistoryPage(query).subscribe({
      next: (response: ApiResponse<SalePage>) => {
        const page = response.data;
        this.sales.set(page?.content ?? []);
        this.hasNext.set(page?.hasNext ?? false);
        this.hasPrevious.set(page?.hasPrevious ?? false);
        this.nextCursor = page?.nextCursor ?? null;
        this.previousCursor = page?.previousCursor ?? null;
        this.isLoading.set(false);
      },
      error: () => {
        this.notifications.error(this.i18nService.translate('SALES_HISTORY.ERROR_LOADING_SALES'));
        this.isLoading.set(false);
      }
    });
  }

  /**
   * Moves the history to the page after the current one.
   */
  goToNextPage(): void {
    if (!this.nextCursor) {
      return;
    }
    this.pendingCursor = this.nextCursor;
    this.pendingDirection = 'next';
    this.loadSales();
  }

  /**
   * Moves the history to the page before the current one.
   */
  goToPreviousPage(): void {
    if (!this.previousCursor) {
      return;
    }
    this.pendingCursor = this.previousCursor;
    this.pendingDirection = 'previous';
    this.loadSales();
  }

  /**
   * Handles a page size change by restarting the navigation from the first page.
   *
   * @param size New page size.
   */
  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.reloadFromFirstPage();
  }

  /**
   * Restarts the list from the first page after a filter changes.
   */
  private reloadFromFirstPage(): void {
    this.resetNavigation();
    this.loadSales();
  }

  /**
   * Clears the cursor boundary so the next read starts from the first page.
   */
  private resetNavigation(): void {
    this.pendingCursor = null;
    this.pendingDirection = 'next';
    this.nextCursor = null;
    this.previousCursor = null;
    this.hasNext.set(false);
    this.hasPrevious.set(false);
  }

  /**
   * Clears loaded sales, summary and cursor state while no branch scope is ready.
   */
  private clearResults(): void {
    this.sales.set([]);
    this.summary.set(EMPTY_SUMMARY);
    this.resetNavigation();
    this.isLoading.set(false);
  }

  /**
   * Loads the aggregated summary for the same date range as the history.
   *
   * @param startDate Start date.
   * @param endDate End date.
   */
  private loadSummary(startDate: Date, endDate: Date): void {
    this.salesService
      .getHistorySummary(
        startDate,
        endDate,
        this.companyOid() ?? undefined,
        this.selectedBranchOid(),
        this.isAllBranchesSelected(),
        this.isWithoutBranchSelected()
      )
      .subscribe({
        next: (response: ApiResponse<SaleHistorySummary>) => {
          this.summary.set(response.data);
        },
        error: () => {
          this.notifications.error(this.i18nService.translate('SALES_HISTORY.ERROR_LOADING_SUMMARY'));
          this.summary.set(EMPTY_SUMMARY);
        }
      });
  }

  /**
   * Resolves the branch identifier to send, omitting it for non-selectors and
   * for the special all-branches and without-branch options.
   *
   * @returns Branch identifier or undefined.
   */
  private selectedBranchOid(): string | undefined {
    if (!this.canSelectBranch || this.isAllBranchesSelected() || this.isWithoutBranchSelected()) {
      return undefined;
    }
    return this.branchOid() ?? undefined;
  }

  /**
   * Whether the "Todas" scope option is currently selected.
   *
   * @returns True when the all-branches option is selected by an allowed role.
   */
  private isAllBranchesSelected(): boolean {
    return this.canSelectBranch && this.branchOid() === this.branchSelection.ALL;
  }

  /**
   * Whether the "Sin sucursal asignada" scope option is currently selected.
   *
   * @returns True when the without-branch option is selected by an allowed role.
   */
  private isWithoutBranchSelected(): boolean {
    return this.canSelectBranch && this.branchOid() === this.branchSelection.WITHOUT_BRANCH;
  }

  /**
   * Formats a date to the required format for the API.
   *
   * @param date The date to format.
   * @param defaultTime The default time to use if no time is provided.
   * @returns The formatted date.
   */
  private getFormattedDate(date: Date, defaultTime: string): Date {
    const datePart = formatDateISO(date);
    return new Date(`${datePart}${SALES_HISTORY_CONSTANTS.DATE.DATE_TIME_SEPARATOR}${defaultTime}`);
  }

  /**
   * Returns the number of product lines in a sale.
   *
   * @param sale Sale data.
   * @returns Product line count.
   */
  productCount(sale: Sale): number {
    return sale.products.length;
  }

  /**
   * Opens the read-only detail dialog for a sale.
   *
   * @param sale Sale to display.
   */
  openDetails(sale: Sale): void {
    this.dialog.open<SaleDetailDialogComponent, SaleDetailData>(SaleDetailDialogComponent, {
      width: '640px',
      maxWidth: '95vw',
      data: { sale }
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
   * Gets the CSS class that colors a profit value by its sign.
   *
   * @param profit Profit value.
   * @returns CSS class for the value.
   */
  getProfitColorClass(profit: number): string {
    return getProfitColorClassUtil(profit);
  }

  /**
   * Navigates to the new sale page.
   */
  goToNewSale(): void {
    this.router.navigate(['/sales']);
  }

  /**
   * Handles search button click by reloading the first page.
   */
  onSearch(): void {
    this.reloadFromFirstPage();
  }
}
