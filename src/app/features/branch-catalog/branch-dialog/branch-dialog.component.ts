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
import { BranchesService } from '@core/application/branches/branches.service';
import { ProductsService } from '@core/application/products/products.service';
import { CreateBranchRequest, UpdateBranchRequest } from '@core/application/dto/branch-request.dto';
import { Branch } from '@core/domain/models/branch.model';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { nonBlank } from '@shared/validators/domain.validators';
import { openConfirmationDialog } from '@shared/utils/dialog.utils';
import { LoadingOverlayComponent } from '@shared/components/loading-overlay/loading-overlay.component';

export type BranchDialogMode = 'create' | 'edit';

export interface BranchDialogData {
  mode: BranchDialogMode;
  branch?: Branch;
}

type BranchFormModel = {
  name: FormControl<string>;
  ubication: FormControl<string>;
  phoneNumber: FormControl<string>;
  transferProducts: FormControl<boolean>;
};

@Component({
  selector: 'app-branch-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    LoadingOverlayComponent
  ],
  templateUrl: './branch-dialog.component.html',
  styleUrls: ['./branch-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BranchDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<BranchDialogComponent>);
  private readonly data = inject<BranchDialogData>(MAT_DIALOG_DATA);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly branchesService = inject(BranchesService);
  private readonly productsService = inject(ProductsService);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly permissionService = inject(PermissionService);
  private readonly companySelectionService = inject(CompanySelectionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly i18nService = inject(I18nService);
  readonly mode: BranchDialogMode = this.data.mode;
  readonly isSaving = signal<boolean>(false);
  readonly showTransferToggle = signal<boolean>(false);

  readonly form: FormGroup<BranchFormModel>;

  constructor() {
    this.form = this.formBuilder.group({
      name: this.formBuilder.control(this.data.branch?.name ?? '', {
        validators: [Validators.required, nonBlank()]
      }),
      ubication: this.formBuilder.control(this.data.branch?.ubication ?? ''),
      phoneNumber: this.formBuilder.control(this.data.branch?.phoneNumber ?? ''),
      transferProducts: this.formBuilder.control(false)
    });

    if (this.mode === 'create') {
      this.productsService.hasProductOutOfBranch(this.getCompanyOid())
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (response) => {
            this.showTransferToggle.set(response.data === true);
          },
          error: () => {
            this.showTransferToggle.set(false);
          }
        });
    }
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
          titleKey: 'BRANCH_CATALOG.CONFIRMATION.TITLE',
          messageKey: 'BRANCH_CATALOG.CONFIRMATION.MESSAGE',
          cancelKey: 'BRANCH_CATALOG.CONFIRMATION.CANCEL',
          confirmKey: 'BRANCH_CATALOG.CONFIRMATION.CONFIRM'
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
    const ubication = this.form.controls.ubication.value.trim();
    const phoneNumber = this.form.controls.phoneNumber.value.trim();

    if (this.mode === 'create') {
      const payload: CreateBranchRequest = {
        name,
        ubication,
        phoneNumber,
        companyOid: this.getCompanyOid(),
        transferProducts: this.form.controls.transferProducts.value
      };

      this.branchesService.createBranch(payload).subscribe({
        next: () => {
          this.isSaving.set(false);
          this.notifications.success(this.i18nService.translate('BRANCH_CATALOG.MESSAGES.CREATED'));
          this.dialogRef.close(true);
        },
        error: (error) => {
          this.isSaving.set(false);
          this.notifications.error(
            extractApiErrorMessage(
              error,
              this.i18nService.translate('BRANCH_CATALOG.MESSAGES.ERROR_CREATING'),
              (key) => this.i18nService.translate(key)
            )
          );
        }
      });
      return;
    }

    const branchId = this.data.branch?.id ?? '';
    const payload: UpdateBranchRequest = {
      name,
      ubication,
      phoneNumber
    };

    this.branchesService.updateBranch(branchId, payload, this.getCompanyOid()).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.notifications.success(this.i18nService.translate('BRANCH_CATALOG.MESSAGES.UPDATED'));
        this.dialogRef.close(true);
      },
      error: (error) => {
        this.isSaving.set(false);
        this.notifications.error(
          extractApiErrorMessage(
            error,
            this.i18nService.translate('BRANCH_CATALOG.MESSAGES.ERROR_UPDATING'),
            (key) => this.i18nService.translate(key)
          )
        );
      }
    });
  }
}
