import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { BranchesService } from '@core/application/branches/branches.service';
import { Branch } from '@core/domain/models/branch.model';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { I18nService } from '@core/i18n/i18n.service';

export interface BranchDeleteDialogData {
  branch: Branch;
  companyOid?: string | null;
}

@Component({
  selector: 'app-branch-delete-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './branch-delete-dialog.component.html',
  styleUrls: ['./branch-delete-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BranchDeleteDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<BranchDeleteDialogComponent>);
  private readonly data = inject<BranchDeleteDialogData>(MAT_DIALOG_DATA);
  private readonly branchesService = inject(BranchesService);
  private readonly notifications = inject(NotificationService);
  readonly i18nService = inject(I18nService);

  readonly branch = this.data.branch;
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

    this.branchesService.deleteBranch(this.branch.id, this.companyOid ?? undefined).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.notifications.success(this.i18nService.translate('BRANCH_CATALOG.MESSAGES.DELETED'));
        this.dialogRef.close(true);
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.notifications.error(extractApiErrorMessage(error, this.i18nService.translate('BRANCH_CATALOG.MESSAGES.ERROR_DELETING')));
      }
    });
  }
}
