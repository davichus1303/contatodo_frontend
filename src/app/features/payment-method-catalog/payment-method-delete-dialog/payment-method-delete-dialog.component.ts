import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PaymentMethodsService } from '@core/application/payment-methods/payment-methods.service';
import { PaymentMethod } from '@core/domain/models/payment-method.model';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { I18nService } from '@core/i18n/i18n.service';

export interface PaymentMethodDeleteDialogData {
  paymentMethod: PaymentMethod;
  companyOid?: string | null;
}

@Component({
  selector: 'app-payment-method-delete-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './payment-method-delete-dialog.component.html',
  styleUrls: ['./payment-method-delete-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentMethodDeleteDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<PaymentMethodDeleteDialogComponent>);
  private readonly data = inject<PaymentMethodDeleteDialogData>(MAT_DIALOG_DATA);
  private readonly paymentMethodsService = inject(PaymentMethodsService);
  private readonly notifications = inject(NotificationService);
  readonly i18nService = inject(I18nService);

  readonly paymentMethod = this.data.paymentMethod;
  readonly companyOid = this.data.companyOid ?? null;
  readonly isDeleting = signal<boolean>(false);

  cancel(): void {
    this.dialogRef.close(false);
  }

  confirm(): void {
    if (this.isDeleting()) {
      return;
    }

    this.isDeleting.set(true);

    this.paymentMethodsService.deletePaymentMethod(this.paymentMethod.id, this.companyOid ?? undefined).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.notifications.success(this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.DELETED'));
        this.dialogRef.close(true);
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.notifications.error(extractApiErrorMessage(error, this.i18nService.translate('PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_DELETING')));
      }
    });
  }
}
