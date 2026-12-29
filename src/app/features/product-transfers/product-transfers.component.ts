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
import { applyCompanySelection } from '@core/application/companies/company-selection.utils';
import { CursorDirection } from '@core/application/dto/acquisition-page.dto';
import { NotificationService } from '@core/application/notifications/notification.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { ProductTransfersService } from '@core/application/product-transfers/product-transfers.service';
import { Company } from '@core/domain/models/company.model';
import { ProductTransfer, ProductTransferItem } from '@core/domain/models/product-transfer.model';
import { I18nService } from '@core/i18n/i18n.service';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { PRODUCT_TRANSFERS_CONSTANTS } from '@shared/constants/product-transfers.constants';
import { openConfirmationDialog } from '@shared/utils/dialog.utils';
import { PermissionDirective } from '@shared/directives/permission.directive';
import { ProductTransferDetailDialogComponent, ProductTransferDetailData } from './product-transfer-detail-dialog/product-transfer-detail-dialog.component';

/**
 * Product transfer list page.
 *
 * <p>Only one page of transfers is loaded at a time and each card previews at
 * most three product lines; the fourth line is rendered blurred to signal that
 * the transfer has more items. Keyset navigation keeps the page size stable.</p>
 */
@Component({
  selector: 'app-product-transfers',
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
  templateUrl: './product-transfers.component.html',
  styleUrls: ['./product-transfers.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductTransfersComponent implements OnInit {
  private readonly productTransfersService = inject(ProductTransfersService);
  private readonly companiesService = inject(CompaniesService);
  private readonly companySelection = inject(CompanySelectionService);
  private readonly permissionService = inject(PermissionService);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  readonly i18nService = inject(I18nService);
  readonly dateRangeForm: FormGroup;

  readonly transfers = signal<ProductTransfer[]>([]);
  readonly companies = signal<Company[]>([]);
  readonly companyOid = this.companySelection.companyOid;
  readonly isLoading = signal<boolean>(false);
  readonly hasNext = signal<boolean>(false);
  readonly hasPrevious = signal<boolean>(false);
  readonly pageSize = signal<number>(PRODUCT_TRANSFERS_CONSTANTS.PAGINATION.DEFAULT_PAGE_SIZE);
  readonly pageSizeOptions = PRODUCT_TRANSFERS_CONSTANTS.PAGINATION.PAGE_SIZE_OPTIONS;
  readonly maxVisibleProducts = PRODUCT_TRANSFERS_CONSTANTS.CARD.MAX_VISIBLE_PRODUCTS;
  readonly moduleRoute = PRODUCT_TRANSFERS_CONSTANTS.ROUTE;

  /** Root sessions must pick the owning company before any scoped read. */
  readonly canSelectCompany = this.permissionService.isRoot();

  private nextCursor: string | null = null;
  private previousCursor: string | null = null;
  private pendingCursor: string | null = null;
  private pendingDirection: CursorDirection = PRODUCT_TRANSFERS_CONSTANTS.PAGINATION.DIRECTION.NEXT;

  constructor() {
    const today = new Date();
    this.dateRangeForm = this.fb.group({
      startDate: [today, Validators.required],
      endDate: [today, Validators.required]
    });
  }

  /**
   * Loads the transfers of the inherited company selection.
   */
  ngOnInit(): void {
    if (this.canSelectCompany) {
      this.loadCompanies();
    }

    if (!this.canSelectCompany || this.companyOid()) {
      this.loadTransfers();
    }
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
        error: (error: unknown) =>
          this.notifications.error(
            extractApiErrorMessage(error, this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_LOADING_COMPANIES))
          )
      });
  }

  /**
   * Whether a root session still needs to choose a company.
   *
   * @returns True when the list cannot be loaded yet.
   */
  isCompanyRequired(): boolean {
    return this.canSelectCompany && !this.companyOid();
  }

  /**
   * Handles a company selection and reloads the list from the first page.
   *
   * @param companyOid Selected company identifier, or null to clear it.
   */
  onCompanySelected(companyOid: string | null): void {
    applyCompanySelection(this.companySelection, companyOid, () => {
      this.resetNavigation();

      if (companyOid) {
        this.loadTransfers();
        return;
      }

      this.transfers.set([]);
    });
  }

  /**
   * Loads the pending page of transfers for the resolved company.
   */
  loadTransfers(): void {
    if (this.dateRangeForm.invalid || this.isCompanyRequired()) {
      return;
    }

    this.isLoading.set(true);
    const startDate = this.dateRangeForm.get('startDate')?.value as Date;
    const endDate = this.dateRangeForm.get('endDate')?.value as Date;
    this.productTransfersService
      .getTransfersPage({
        startDate,
        endDate,
        companyOid: this.companyOid() ?? undefined,
        cursor: this.pendingCursor ?? undefined,
        direction: this.pendingDirection,
        size: this.pageSize()
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const page = response.data;
          this.transfers.set(page?.content ?? []);
          this.hasNext.set(page?.hasNext ?? false);
          this.hasPrevious.set(page?.hasPrevious ?? false);
          this.nextCursor = page?.nextCursor ?? null;
          this.previousCursor = page?.previousCursor ?? null;
          this.isLoading.set(false);
        },
        error: (error: unknown) => {
          this.notifications.error(
            extractApiErrorMessage(error, this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_LOADING_TRANSFERS))
          );
          this.isLoading.set(false);
        }
      });
  }

  /**
   * Moves to the next page.
   */
  goToNextPage(): void {
    if (!this.nextCursor) {
      return;
    }
    this.pendingCursor = this.nextCursor;
    this.pendingDirection = PRODUCT_TRANSFERS_CONSTANTS.PAGINATION.DIRECTION.NEXT;
    this.loadTransfers();
  }

  /**
   * Moves to the previous page.
   */
  goToPreviousPage(): void {
    if (!this.previousCursor) {
      return;
    }
    this.pendingCursor = this.previousCursor;
    this.pendingDirection = PRODUCT_TRANSFERS_CONSTANTS.PAGINATION.DIRECTION.PREVIOUS;
    this.loadTransfers();
  }

  /**
   * Applies the selected date range by reloading the first page.
   */
  onSearch(): void {
    this.reloadFromFirstPage();
  }

  /**
   * Handles a page size change by restarting from the first page.
   *
   * @param size New page size.
   */
  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.resetNavigation();
    this.loadTransfers();
  }

  /**
   * Clears the keyset boundary so the next read starts at the first page.
   */
  private resetNavigation(): void {
    this.pendingCursor = null;
    this.pendingDirection = PRODUCT_TRANSFERS_CONSTANTS.PAGINATION.DIRECTION.NEXT;
    this.nextCursor = null;
    this.previousCursor = null;
    this.hasNext.set(false);
    this.hasPrevious.set(false);
  }

  /**
   * Product lines previewed on a card (at most three).
   *
   * @param transfer Transfer being rendered.
   * @returns First product lines of the transfer.
   */
  previewProducts(transfer: ProductTransfer): readonly ProductTransferItem[] {
    return transfer.products.slice(0, this.maxVisibleProducts);
  }

  /**
   * Fourth product line blurred to hint that the transfer has more items.
   *
   * @param transfer Transfer being rendered.
   * @returns Blurred line, or null when every line fits in the preview.
   */
  blurredProduct(transfer: ProductTransfer): ProductTransferItem | null {
    return transfer.products.length > this.maxVisibleProducts
      ? transfer.products[this.maxVisibleProducts]
      : null;
  }

  /**
   * Origin branch name shown in the card header.
   *
   * @param transfer Transfer being rendered.
   * @returns Origin branch name, or an em dash when it has no lines.
   */
  originBranchName(transfer: ProductTransfer): string {
    return transfer.products[0]?.originBranchName ?? PRODUCT_TRANSFERS_CONSTANTS.DISPLAY.EMPTY_VALUE;
  }

  /**
   * Destination branch name shown in the card header and used by dialogs.
   *
   * @param transfer Transfer being rendered.
   * @returns Destination branch name, or an em dash when it has no lines.
   */
  destinationBranchName(transfer: ProductTransfer): string {
    return transfer.products[0]?.destinationBranchName ?? PRODUCT_TRANSFERS_CONSTANTS.DISPLAY.EMPTY_VALUE;
  }

  /**
   * Formats the creation date of a transfer.
   *
   * @param transfer Transfer being rendered.
   * @returns Localized date and time, or an em dash.
   */
  formatDate(transfer: ProductTransfer): string {
    if (!transfer.createdDate) {
      return PRODUCT_TRANSFERS_CONSTANTS.DISPLAY.EMPTY_VALUE;
    }
    return new Date(transfer.createdDate).toLocaleString(GENERAL_CONSTANTS.CURRENCY.LOCALE);
  }

  /**
   * Navigates to the create transfer form.
   */
  goToNewTransfer(): void {
    this.router.navigate([
      PRODUCT_TRANSFERS_CONSTANTS.ROUTE,
      PRODUCT_TRANSFERS_CONSTANTS.ROUTE_SEGMENTS.NEW
    ]);
  }

  /**
   * Navigates to the edit form of a transfer.
   *
   * @param transfer Transfer being edited.
   */
  openEdit(transfer: ProductTransfer): void {
    this.router.navigate([
      PRODUCT_TRANSFERS_CONSTANTS.ROUTE,
      PRODUCT_TRANSFERS_CONSTANTS.ROUTE_SEGMENTS.EDIT,
      transfer.id
    ]);
  }

  /**
   * Opens the read-only detail dialog of a transfer.
   *
   * @param transfer Transfer being displayed.
   */
  openDetails(transfer: ProductTransfer): void {
    this.dialog.open<ProductTransferDetailDialogComponent, ProductTransferDetailData>(
      ProductTransferDetailDialogComponent,
      {
        width: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.DETAILS.WIDTH,
        maxWidth: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.DETAILS.MAX_WIDTH,
        data: { transfer }
      }
    );
  }

  /**
   * Confirms and deletes a transfer, reverting its stock movements on the backend.
   *
   * @param transfer Transfer being deleted.
   */
  confirmDelete(transfer: ProductTransfer): void {
    const dialogRef = openConfirmationDialog(this.dialog, {
      titleKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.DELETE.TITLE,
      messageKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.DELETE.MESSAGE,
      cancelKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.DELETE.CANCEL,
      confirmKey: PRODUCT_TRANSFERS_CONSTANTS.DIALOGS.DELETE.CONFIRM,
      messageParams: { id: transfer.id }
    });

    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.deleteTransfer(transfer);
        }
      });
  }

  /**
   * Sends the logical delete of a transfer.
   *
   * @param transfer Transfer being deleted.
   */
  private deleteTransfer(transfer: ProductTransfer): void {
    this.productTransfersService
      .deleteTransfer(transfer.id, this.companyOid() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.notifications.success(
            this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.DELETED)
          );
          this.reloadFromFirstPage();
        },
        error: (error: unknown) =>
          this.notifications.error(
            extractApiErrorMessage(error, this.i18nService.translate(PRODUCT_TRANSFERS_CONSTANTS.MESSAGES.ERROR_DELETING))
          )
      });
  }

  /**
   * Reloads the list from its first page after a mutation.
   */
  private reloadFromFirstPage(): void {
    this.resetNavigation();
    this.loadTransfers();
  }
}
