import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { PaymentMethodsService } from '@core/application/payment-methods/payment-methods.service';
import { CreatePaymentMethodRequest, UpdatePaymentMethodRequest } from '@core/application/dto/payment-method-request.dto';
import { PaymentMethod } from '@core/domain/models/payment-method.model';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { nonBlank } from '@shared/validators/domain.validators';
import { openConfirmationDialog } from '@shared/utils/dialog.utils';

export type PaymentMethodDialogMode = 'create' | 'edit';

export interface PaymentMethodDialogData {
  mode: PaymentMethodDialogMode;
  paymentMethod?: PaymentMethod;
}

type PaymentMethodFormModel = {
  name: FormControl<string>;
  description: FormControl<string>;
  isDefault: FormControl<boolean>;
};

@Component({
  selector: 'app-payment-method-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule
  ],
  templateUrl: './payment-method-dialog.component.html',
  styleUrls: ['./payment-method-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentMethodDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<PaymentMethodDialogComponent>);
  private readonly data = inject<PaymentMethodDialogData>(MAT_DIALOG_DATA);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly paymentMethodsService = inject(PaymentMethodsService);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly permissionService = inject(PermissionService);
  private readonly companySelectionService = inject(CompanySelectionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly i18nService = inject(I18nService);
  readonly mode: PaymentMethodDialogMode = this.data.mode;
  readonly isSaving = signal<boolean>(false);

  readonly form: FormGroup<PaymentMethodFormModel>;

  constructor() {
    this.form = this.formBuilder.group({
      name: this.formBuilder.control(this.data.paymentMethod?.name ?? '', {
        validators: [Validators.required, nonBlank()]
      }),
      description: this.formBuilder.control(this.data.paymentMethod?.description ?? ''),
      isDefault: this.formBuilder.control(this.data.paymentMethod?.isDefault ?? false)
    });
  }

  cancel(): void {
    this.dialogRef.close();
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (this.isSaving()) {
      return;
    }

    if (this.mode === 'edit') {
      const confirmation = openConfirmationDialog(
        this.dialog,
        {
          titleKey: 'PAYMENT_METHOD_CATALOG.CONFIRMATION.TITLE',
          messageKey: 'PAYMENT_METHOD_CATALOG.CONFIRMATION.MESSAGE',
          cancelKey: 'PAYMENT_METHOD_CATALOG.CONFIRMATION.CANCEL',
          confirmKey: 'PAYMENT_METHOD_CATALOG.CONFIRMATION.CONFIRM'
        },
        '320px'
      );

      confirmation.afterClosed()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((confirmed: boolean | undefined) => {
          if (confirmed) {
            this.save();
          }
        });
      return;
    }

    this.save();
  }

  get isSubmitDisabled(): boolean {
    return this.isSaving() || this.form.invalid;
  }

  private getCompanyOid(): string | undefined {
    if (this.permissionService.isRoot()) {
      const selected = this.companySelectionService.companyOid();
      return selected && selected.length > 0 ? selected : undefined;
    }
    return undefined;
  }

  private save(): void {
    if (this.isSaving()) {
      return;
    }

    this.isSaving.set(true);
    const name = this.form.controls.name.value.trim();
    const description = this.form.controls.description.value.trim();

    if (this.mode === 'create') {
      const payload: CreatePaymentMethodRequest = {
        name,
        description,
        companyOid: this.getCompanyOid(),
        isDefault: this.form.controls.isDefault.value
      };

      this.paymentMethodsService.createPaymentMethod(payload).subscribe({
        next: () => {
          this.isSaving.set(false);
          this.notifications.success(this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.CREATED'));
          this.dialogRef.close(true);
        },
        error: (error) => {
          this.isSaving.set(false);
          this.notifications.error(extractApiErrorMessage(error, this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_CREATING')));
        }
      });
      return;
    }

    const paymentMethodId = this.data.paymentMethod?.id ?? '';
    const payload: UpdatePaymentMethodRequest = {
      name,
      description,
      isDefault: this.form.controls.isDefault.value
    };

    this.paymentMethodsService.updatePaymentMethod(paymentMethodId, payload, this.getCompanyOid()).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.notifications.success(this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.UPDATED'));
        this.dialogRef.close(true);
      },
      error: (error) => {
        this.isSaving.set(false);
        this.notifications.error(extractApiErrorMessage(error, this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_UPDATING')));
      }
    });
  }
}
