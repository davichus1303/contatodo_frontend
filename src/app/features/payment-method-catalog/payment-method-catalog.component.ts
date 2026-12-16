import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleChange, MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PaymentMethodsService } from '@core/application/payment-methods/payment-methods.service';
import { PaymentMethod } from '@core/domain/models/payment-method.model';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { UpdatePaymentMethodRequest } from '@core/application/dto/payment-method-request.dto';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { I18nService } from '@core/i18n/i18n.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { Company } from '@core/domain/models/company.model';
import { PermissionDirective } from '@shared/directives/permission.directive';
import { addPendingId, removePendingId } from '@shared/utils/pending-ids.utils';
import { openConfirmationDialog } from '@shared/utils/dialog.utils';
import { PaymentMethodDialogComponent } from './payment-method-dialog/payment-method-dialog.component';
import { DeleteDialogComponent, DeleteDialogData } from '@shared/components/delete-dialog/delete-dialog.component';

@Component({
  selector: 'app-payment-method-catalog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTooltipModule,
    PermissionDirective
  ],
  templateUrl: './payment-method-catalog.component.html',
  styleUrls: ['./payment-method-catalog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentMethodCatalogComponent implements OnDestroy {
  private readonly paymentMethodsService = inject(PaymentMethodsService);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly companySelectionService = inject(CompanySelectionService);
  private readonly permissionService = inject(PermissionService);
  private readonly companiesService = inject(CompaniesService);
  private readonly destroy$ = new Subject<void>();
  readonly i18nService = inject(I18nService);

  readonly searchControl = new FormControl<string>('');
  readonly searchTerm = signal<string>('');
  readonly paymentMethods = signal<PaymentMethod[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly updatingIds = signal<Set<string>>(new Set());
  readonly companies = signal<Company[]>([]);
  readonly companyOid = signal<string | null>(null);

  readonly canSelectCompany = this.permissionService.isRoot();

  readonly filteredPaymentMethods = computed(() => {
    const searchTerm = this.searchTerm().trim().toLowerCase();
    const filtered = this.paymentMethods().filter((paymentMethod) => {
      const description = paymentMethod.description?.toLowerCase() ?? '';
      return (
        paymentMethod.name.toLowerCase().includes(searchTerm) ||
        description.includes(searchTerm)
      );
    });
    filtered.sort((a, b) => a.name.localeCompare(b.name));
    return filtered;
  });

  constructor() {
    this.searchTerm.set(this.searchControl.value ?? '');
    this.searchControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((value: string | null) => {
      this.searchTerm.set(value ?? '');
    });
    this.init();
  }

  private init(): void {
    this.companyOid.set(this.companySelectionService.companyOid());
    if (this.canSelectCompany) {
      this.loadCompanies();
      if (this.companyOid()) {
        this.loadPaymentMethods();
      }
    } else {
      this.loadPaymentMethods();
    }
  }

  private loadCompanies(): void {
    this.companiesService.getActiveCompanies().subscribe({
      next: (response: ApiResponse<Company[]>) => {
        this.companies.set(response.data ?? []);
      },
      error: () => {
        this.notifications.error(this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_LOADING_COMPANIES'));
      }
    });
  }

  onCompanySelected(companyOid: string | null): void {
    this.companyOid.set(companyOid);
    this.companySelectionService.select(companyOid);
    if (companyOid || !this.canSelectCompany) {
      this.loadPaymentMethods();
    } else {
      this.paymentMethods.set([]);
    }
  }

  private loadPaymentMethods(): void {
    if (this.isLoading()) {
      return;
    }
    if (this.canSelectCompany && !this.companyOid()) {
      return;
    }

    this.isLoading.set(true);
    const companyOid = this.canSelectCompany ? this.companyOid() ?? undefined : undefined;

    this.paymentMethodsService.getPaymentMethods(companyOid).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (response: ApiResponse<PaymentMethod[]>) => {
        this.paymentMethods.set(response.data ?? []);
        this.isLoading.set(false);
      },
      error: () => {
        this.notifications.error(this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_LOADING'));
        this.isLoading.set(false);
      }
    });
  }

  openCreateDialog(): void {
    const dialogRef = this.dialog.open(PaymentMethodDialogComponent, {
      width: '460px',
      data: { mode: 'create' }
    });

    dialogRef.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((saved: boolean | undefined) => {
      if (saved) {
        this.loadPaymentMethods();
      }
    });
  }

  openEditDialog(paymentMethod: PaymentMethod): void {
    const dialogRef = this.dialog.open(PaymentMethodDialogComponent, {
      width: '460px',
      data: { mode: 'edit', paymentMethod }
    });

    dialogRef.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((saved: boolean | undefined) => {
      if (saved) {
        this.loadPaymentMethods();
      }
    });
  }

  openDeleteDialog(paymentMethod: PaymentMethod): void {
    const companyOid = this.canSelectCompany ? this.companyOid() ?? undefined : undefined;
    const dialogRef = this.dialog.open(DeleteDialogComponent, {
      width: '380px',
      data: {
        titleKey: 'PAYMENT_METHOD_CATALOG.DELETE_DIALOG.TITLE',
        messageKey: 'PAYMENT_METHOD_CATALOG.DELETE_DIALOG.MESSAGE',
        entityName: paymentMethod.name,
        cancelKey: 'PAYMENT_METHOD_CATALOG.DELETE_DIALOG.CANCEL',
        confirmKey: 'PAYMENT_METHOD_CATALOG.DELETE_DIALOG.DELETE',
        successMessageKey: 'PAYMENT_METHOD_CATALOG.MESSAGES.DELETED',
        errorMessageKey: 'PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_DELETING',
        deleteFn: () => this.paymentMethodsService.deletePaymentMethod(paymentMethod.id, companyOid)
      } satisfies DeleteDialogData
    });

    dialogRef.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((deleted: boolean | undefined) => {
      if (deleted) {
        this.loadPaymentMethods();
      }
    });
  }

  getStatusBadgeClass(isActive: boolean): string {
    return isActive ? 'status-badge active' : 'status-badge inactive';
  }

  onStatusToggle(paymentMethod: PaymentMethod, event: MatSlideToggleChange): void {
    const previousValue = paymentMethod.isActive;
    const newValue = event.checked;

    if (this.updatingIds().has(paymentMethod.id)) {
      event.source.checked = previousValue;
      return;
    }

    event.source.checked = previousValue;

    const dialogRef = openConfirmationDialog(
      this.dialog,
      {
        titleKey: newValue ? 'PAYMENT_METHOD_CATALOG.CONFIRM_ACTIVATE_TITLE' : 'PAYMENT_METHOD_CATALOG.CONFIRM_DEACTIVATE_TITLE',
        messageKey: newValue ? 'PAYMENT_METHOD_CATALOG.CONFIRM_ACTIVATE_MESSAGE' : 'PAYMENT_METHOD_CATALOG.CONFIRM_DEACTIVATE_MESSAGE',
        cancelKey: 'PAYMENT_METHOD_CATALOG.ACTIONS.CANCEL',
        confirmKey: newValue ? 'PAYMENT_METHOD_CATALOG.ACTIONS.ACTIVATE' : 'PAYMENT_METHOD_CATALOG.ACTIONS.DEACTIVATE'
      },
      '420px'
    );

    dialogRef.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((confirmed: boolean | undefined) => {
      if (!confirmed) {
        event.source.checked = previousValue;
        return;
      }

      event.source.checked = newValue;

      this.updatingIds.update((ids) => addPendingId(ids, paymentMethod.id));

      const payload: UpdatePaymentMethodRequest = { isActive: newValue };
      const companyOid = this.canSelectCompany ? this.companyOid() ?? undefined : undefined;

      this.paymentMethodsService.updatePaymentMethod(paymentMethod.id, payload, companyOid).pipe(
        takeUntil(this.destroy$)
      ).subscribe({
        next: () => {
          this.paymentMethods.update((paymentMethods) => paymentMethods.map((current) =>
            current.id === paymentMethod.id ? { ...current, isActive: newValue } : current
          ));
          this.updatingIds.update((ids) => removePendingId(ids, paymentMethod.id));
          this.notifications.success(this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.STATUS_UPDATED'));
        },
        error: (error) => {
          event.source.checked = previousValue;
          this.updatingIds.update((ids) => removePendingId(ids, paymentMethod.id));
          this.notifications.error(extractApiErrorMessage(error, this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_UPDATING_STATUS')));
        }
      });
    });
  }

  onDefaultToggle(paymentMethod: PaymentMethod, event: MatSlideToggleChange): void {
    const previousValue = paymentMethod.isDefault;
    const newValue = event.checked;

    // Solo se permite marcar como predeterminado desde la lista; no desmarcar.
    if (!newValue) {
      event.source.checked = previousValue;
      return;
    }

    if (previousValue || this.updatingIds().has(paymentMethod.id)) {
      event.source.checked = previousValue;
      return;
    }

    event.source.checked = previousValue;

    const dialogRef = openConfirmationDialog(
      this.dialog,
      {
        titleKey: 'PAYMENT_METHOD_CATALOG.CONFIRM_SET_DEFAULT_TITLE',
        messageKey: 'PAYMENT_METHOD_CATALOG.CONFIRM_SET_DEFAULT_MESSAGE',
        cancelKey: 'PAYMENT_METHOD_CATALOG.ACTIONS.CANCEL',
        confirmKey: 'PAYMENT_METHOD_CATALOG.ACTIONS.SET_DEFAULT'
      },
      '420px'
    );

    dialogRef.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((confirmed: boolean | undefined) => {
      if (!confirmed) {
        event.source.checked = previousValue;
        return;
      }

      event.source.checked = newValue;
      this.updatingIds.update((ids) => addPendingId(ids, paymentMethod.id));

      const companyOid = this.canSelectCompany ? this.companyOid() ?? undefined : undefined;
      const payload: UpdatePaymentMethodRequest = { isDefault: true };

      this.paymentMethodsService.updatePaymentMethod(paymentMethod.id, payload, companyOid).pipe(
        takeUntil(this.destroy$)
      ).subscribe({
        next: () => {
          this.paymentMethods.update((paymentMethods) =>
            paymentMethods.map((current) => ({
              ...current,
              isDefault: current.id === paymentMethod.id
            }))
          );
          this.updatingIds.update((ids) => removePendingId(ids, paymentMethod.id));
          this.notifications.success(this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.DEFAULT_UPDATED'));
        },
        error: (error) => {
          event.source.checked = previousValue;
          this.updatingIds.update((ids) => removePendingId(ids, paymentMethod.id));
          this.notifications.error(extractApiErrorMessage(error, this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_UPDATING_DEFAULT')));
        }
      });
    });
  }

  isUpdating(paymentMethodId: string): boolean {
    return this.updatingIds().has(paymentMethodId);
  }

  isCreateDisabled(): boolean {
    return this.canSelectCompany && !this.companyOid();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
