import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Observable } from 'rxjs';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { I18nService } from '@core/i18n/i18n.service';

export interface DeleteDialogData {
  titleKey: string;
  messageKey: string;
  entityName: string;
  cancelKey: string;
  confirmKey: string;
  successMessageKey: string;
  errorMessageKey: string;
  deleteFn: () => Observable<unknown>;
}

@Component({
  selector: 'app-delete-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './delete-dialog.component.html',
  styleUrls: ['./delete-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DeleteDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<DeleteDialogComponent>);
  private readonly data = inject<DeleteDialogData>(MAT_DIALOG_DATA);
  private readonly notifications = inject(NotificationService);
  readonly i18nService = inject(I18nService);

  readonly entityName = this.data.entityName;
  readonly titleKey = this.data.titleKey;
  readonly messageKey = this.data.messageKey;
  readonly cancelKey = this.data.cancelKey;
  readonly confirmKey = this.data.confirmKey;
  readonly isDeleting = signal<boolean>(false);

  cancel(): void {
    this.dialogRef.close(false);
  }

  confirm(): void {
    if (this.isDeleting()) {
      return;
    }

    this.isDeleting.set(true);

    this.data.deleteFn().subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.notifications.success(this.i18nService.translate(this.data.successMessageKey));
        this.dialogRef.close(true);
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.notifications.error(
          extractApiErrorMessage(
            error,
            this.i18nService.translate(this.data.errorMessageKey),
            (key) => this.i18nService.translate(key)
          )
        );
      }
    });
  }
}
