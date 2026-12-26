import { Component, inject, signal, ChangeDetectionStrategy, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { CursorDirection } from '@core/application/dto/acquisition-page.dto';
import { NotificationService } from '@core/application/notifications/notification.service';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AcquisitionsService } from '@core/application/acquisitions/acquisitions.service';
import { Acquisition, AcquisitionSummary } from '@core/domain/models/acquisition.model';
import { AcquisitionPageQuery } from '@core/application/dto/acquisition-page.dto';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { Company } from '@core/domain/models/company.model';
import { PermissionService } from '@core/application/permissions/permission.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { ACQUISITIONS_CONSTANTS } from '@shared/constants/acquisitions.constants';
import { formatCurrency as formatCurrencyUtil } from '@shared/utils/format.utils';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionDirective } from '@shared/directives/permission.directive';

@Component({
  selector: 'app-acquisitions',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatInputModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatProgressSpinnerModule,
    MatFormFieldModule,
    MatSelectModule,
    PermissionDirective
  ],
  templateUrl: './acquisitions.component.html',
  styleUrls: ['./acquisitions.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AcquisitionsComponent implements OnDestroy {
  private readonly acquisitionsService = inject(AcquisitionsService);
  private readonly unitOfMeasureCatalog = inject(UnitOfMeasureCatalogService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  readonly i18nService = inject(I18nService);
  private readonly companiesService = inject(CompaniesService);
  private readonly companySelection = inject(CompanySelectionService);
  private readonly permissionService = inject(PermissionService);
  private readonly destroy$ = new Subject<void>();

  readonly startDateControl = new FormControl<Date>(this.getDefaultStartDate());
  readonly endDateControl = new FormControl<Date>(this.getDefaultEndDate());
  readonly acquisitions = signal<Acquisition[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly companies = signal<Company[]>([]);
  readonly companyOid = signal<string | null>(null);
  /** Aggregated totals computed by the backend over the whole date range. */
  readonly summary = signal<AcquisitionSummary>({ totalInvestment: 0, totalExpenses: 0 });
  readonly hasNext = signal<boolean>(false);
  readonly hasPrevious = signal<boolean>(false);
  readonly pageSize = signal<number>(ACQUISITIONS_CONSTANTS.PAGINATION.DEFAULT_PAGE_SIZE);
  readonly pageSizeOptions = ACQUISITIONS_CONSTANTS.PAGINATION.PAGE_SIZE_OPTIONS;
  /** Unit names resolved from the historical catalog, keyed by identifier. */
  readonly unitNames = signal<ReadonlyMap<string, string>>(new Map());

  private nextCursor: string | null = null;
  private previousCursor: string | null = null;
  private pendingCursor: string | null = null;
  private pendingDirection: CursorDirection = 'next';

  /** True when the session can pick the company that scopes the acquisitions. */
  readonly canSelectCompany = this.permissionService.isRoot();

  constructor() {
    this.startDateControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.reloadFromFirstPage());
    this.endDateControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.reloadFromFirstPage());
    this.init();
  }

  /**
   * Restores the company chosen in another module and loads acquisitions.
   *
   * <p>A root session must pick a company first, so the date filters stay
   * disabled and no unscoped read is issued until then.</p>
   */
  private init(): void {
    this.companyOid.set(this.companySelection.companyOid());

    if (this.canSelectCompany) {
      this.loadCompanies();
      this.disableDateRange();
      if (this.companyOid()) {
        this.enableDateRange();
        this.loadUnitNames();
        this.loadAcquisitions();
      }
    } else {
      this.loadUnitNames();
      this.loadAcquisitions();
    }
  }

  /**
   * Loads the non-deleted units of measure so historical acquisitions keep
   * their unit name even after a unit is deactivated.
   */
  private loadUnitNames(): void {
    this.unitOfMeasureCatalog.getHistoricalUnits(this.companyOid() ?? undefined)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (units) => {
          this.unitNames.set(new Map(units.map(unit => [unit.id, unit.name] as const)));
        },
        error: () => {
          this.unitNames.set(new Map());
        }
      });
  }

  /**
   * Resolves the unit name of an acquisition.
   *
   * @param acquisition Acquisition whose unit must be resolved.
   * @returns Unit name, the raw identifier as a fallback, or an empty string.
   */
  getUnitName(acquisition: Acquisition): string {
    const oid = acquisition.unitOfMeasureOid ?? acquisition.unitOfMeasure;
    if (!oid) {
      return '';
    }

    return this.unitNames().get(oid) ?? oid;
  }

  /**
   * Loads the active, non-deleted companies available to a root session.
   */
  private loadCompanies(): void {
    this.companiesService.getActiveCompanies().pipe(takeUntil(this.destroy$)).subscribe({
      next: (response: ApiResponse<Company[]>) => {
        this.companies.set(response.data ?? []);
      },
      error: (error: unknown) => {
        this.notifications.error(
          extractApiErrorMessage(error, this.i18nService.translate('ACQUISITIONS.MESSAGES.ERROR_LOADING_COMPANIES'))
        );
      }
    });
  }

  /**
   * Handles a company selection and reloads the acquisitions of that company.
   *
   * @param companyOid Selected company identifier, or an empty value to clear.
   */
  onCompanySelected(companyOid: string | null): void {
    this.companyOid.set(companyOid);
    this.companySelection.select(companyOid);
    this.resetNavigation();

    if (companyOid) {
      this.enableDateRange();
      this.loadUnitNames();
      this.loadAcquisitions();
    } else {
      this.disableDateRange();
      this.acquisitions.set([]);
      this.hasNext.set(false);
      this.hasPrevious.set(false);
      this.summary.set({ totalInvestment: 0, totalExpenses: 0 });
      this.unitNames.set(new Map());
    }
  }

  /**
   * True while a root session has not chosen a company, which blocks both the
   * date filters and the creation of acquisitions.
   */
  isCompanyRequired(): boolean {
    return this.canSelectCompany && !this.companyOid();
  }

  /**
   * Unlocks the date filters once a company scopes the read.
   *
   * <p>Toggling the state must not emit, otherwise every control would fire a
   * read of its own and duplicate the request the caller already triggers.</p>
   */
  private enableDateRange(): void {
    this.startDateControl.enable({ emitEvent: false });
    this.endDateControl.enable({ emitEvent: false });
  }

  /**
   * Locks the date filters while the company that scopes the read is unknown.
   */
  private disableDateRange(): void {
    this.startDateControl.disable({ emitEvent: false });
    this.endDateControl.disable({ emitEvent: false });
  }

  /**
   * Gets the default start date with time set to 07:00:00.
   *
   * @returns Default start date.
   */
  private getDefaultStartDate(): Date {
    const now = new Date();
    now.setHours(
      ACQUISITIONS_CONSTANTS.DATE.DEFAULT_START_HOUR,
      ACQUISITIONS_CONSTANTS.DATE.DEFAULT_START_MINUTE,
      ACQUISITIONS_CONSTANTS.DATE.DEFAULT_START_SECOND,
      0
    );
    return now;
  }

  /**
   * Gets the default end date with time set to 23:59:59.999.
   *
   * @returns Default end date.
   */
  private getDefaultEndDate(): Date {
    const now = new Date();
    now.setHours(
      ACQUISITIONS_CONSTANTS.DATE.DEFAULT_END_HOUR,
      ACQUISITIONS_CONSTANTS.DATE.DEFAULT_END_MINUTE,
      ACQUISITIONS_CONSTANTS.DATE.DEFAULT_END_SECOND,
      ACQUISITIONS_CONSTANTS.DATE.DEFAULT_END_MILLISECOND
    );
    return now;
  }

  /**
   * Loads acquisitions from the backend based on the selected date range.
   *
   * <p>Only the requested page travels over the wire; the totals are loaded
   * separately over the whole range so they are not limited to the page.</p>
   */
  loadAcquisitions(): void {
    if (this.isCompanyRequired()) {
      return;
    }

    this.isLoading.set(true);
    const startDate = this.startDateControl.value;
    const endDate = this.endDateControl.value;

    const query: AcquisitionPageQuery = {
      companyOid: this.companyOid() ?? undefined,
      startDate: startDate ?? undefined,
      endDate: endDate ?? undefined,
      cursor: this.pendingCursor ?? undefined,
      direction: this.pendingDirection,
      size: this.pageSize()
    };

    this.acquisitionsService
      .getAcquisitionsPage(query)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const page = response.data;
          this.acquisitions.set(page?.content ?? []);
          this.hasNext.set(page?.hasNext ?? false);
          this.hasPrevious.set(page?.hasPrevious ?? false);
          this.nextCursor = page?.nextCursor ?? null;
          this.previousCursor = page?.previousCursor ?? null;
          this.isLoading.set(false);
        },
        error: () => {
          this.notifications.error(ACQUISITIONS_CONSTANTS.MESSAGES.ERROR_LOADING_ACQUISITIONS);
          this.isLoading.set(false);
        }
      });

    this.loadSummary(startDate ?? undefined, endDate ?? undefined);
  }

  /**
   * Loads the aggregated totals for the same range as the list.
   *
   * @param startDate Optional start date.
   * @param endDate Optional end date.
   */
  private loadSummary(startDate?: Date, endDate?: Date): void {
    this.acquisitionsService
      .getAcquisitionsSummary(startDate, endDate, this.companyOid() ?? undefined)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.summary.set(response.data ?? { totalInvestment: 0, totalExpenses: 0 });
        },
        error: () => {
          this.summary.set({ totalInvestment: 0, totalExpenses: 0 });
        }
      });
  }

  /**
   * Moves the list to the page after the current one.
   */
  goToNextPage(): void {
    if (!this.nextCursor) {
      return;
    }
    this.pendingCursor = this.nextCursor;
    this.pendingDirection = 'next';
    this.loadAcquisitions();
  }

  /**
   * Moves the list to the page before the current one.
   */
  goToPreviousPage(): void {
    if (!this.previousCursor) {
      return;
    }
    this.pendingCursor = this.previousCursor;
    this.pendingDirection = 'previous';
    this.loadAcquisitions();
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
    this.loadAcquisitions();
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
   * Navigates to the new acquisition page.
   */
  goToNewAcquisition(): void {
    this.router.navigate(['/acquisitions/new']);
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
   * Formats a date string for display.
   *
   * @param dateString Date string to format.
   * @returns Formatted date string.
   */
  formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString(GENERAL_CONSTANTS.CURRENCY.LOCALE, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Cleanup on component destroy.
   */
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
