import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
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
import { CompaniesService } from '@core/application/companies/companies.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { SalesService } from '@core/application/sales/sales.service';
import { Company } from '@core/domain/models/company.model';
import { Sale, SaleHistorySummary } from '@core/domain/models/sale.model';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionDirective } from '@shared/directives/permission.directive';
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
 * the UI.</p>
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
  readonly filteredSales = signal<Sale[]>([]);
  readonly summary = signal<SaleHistorySummary>(EMPTY_SUMMARY);
  readonly isLoading = signal<boolean>(false);
  readonly companies = signal<Company[]>([]);
  readonly companyOid = signal<string | null>(null);

  private readonly permissionService = inject(PermissionService);
  private readonly salesService = inject(SalesService);
  private readonly companiesService = inject(CompaniesService);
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
   * <p>The history inherits the company picked on the sales page: when one is
   * available the sales load right away. Without an inherited company a root
   * session defers the load until a company is chosen in the selector; any
   * other session relies on the company claim carried by its own token.</p>
   */
  ngOnInit(): void {
    this.companyOid.set(this.companySelection.companyOid());

    if (this.canSelectCompany) {
      this.loadCompanies();
    }

    if (!this.canSelectCompany || this.companyOid()) {
      this.loadSales();
    }

    this.searchControl.get('search')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        this.filterSales(value);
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
   * Handles a company selection and reloads the history for that company.
   *
   * @param companyOid Selected company identifier, or an empty value to clear.
   */
  onCompanySelected(companyOid: string | null): void {
    this.companyOid.set(companyOid);
    this.companySelection.select(companyOid);
    this.loadSales();
  }

  /**
   * Loads sales for the selected date range.
   */
  public loadSales(): void {
    if (this.dateRangeForm.invalid) {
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

    this.salesService
      .getSalesByDateRange(
        formattedStartDate,
        formattedEndDate,
        this.companyOid() ?? undefined
      )
      .subscribe({
        next: (response: ApiResponse<Sale[]>) => {
          this.sales.set(response.data || []);
          this.filteredSales.set([...this.sales()]);
          this.isLoading.set(false);
        },
        error: () => {
          this.notifications.error(this.i18nService.translate('SALES_HISTORY.ERROR_LOADING_SALES'));
          this.isLoading.set(false);
        }
      });
  }

  /**
   * Loads the aggregated summary for the same date range as the history.
   *
   * @param startDate Start date.
   * @param endDate End date.
   */
  private loadSummary(startDate: Date, endDate: Date): void {
    this.salesService
      .getHistorySummary(startDate, endDate, this.companyOid() ?? undefined)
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
   * Filters sales by the product names they contain.
   *
   * @param searchTerm Search term.
   */
  filterSales(searchTerm: string): void {
    if (!searchTerm) {
      this.filteredSales.set([...this.sales()]);
      return;
    }

    const term = searchTerm.toLowerCase();
    this.filteredSales.set(
      this.sales().filter((sale) =>
        sale.products.some((product) => product.productName?.toLowerCase().includes(term))
      )
    );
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
   * Handles search button click.
   */
  onSearch(): void {
    this.loadSales();
  }
}
