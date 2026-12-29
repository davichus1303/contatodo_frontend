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
import { BranchesService } from '@core/application/branches/branches.service';
import { Branch } from '@core/domain/models/branch.model';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { UpdateBranchRequest } from '@core/application/dto/branch-request.dto';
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
import { BranchDialogComponent } from './branch-dialog/branch-dialog.component';
import { DeleteDialogComponent, DeleteDialogData } from '@shared/components/delete-dialog/delete-dialog.component';

@Component({
  selector: 'app-branch-catalog',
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
  templateUrl: './branch-catalog.component.html',
  styleUrls: ['./branch-catalog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BranchCatalogComponent implements OnDestroy {
  private readonly branchesService = inject(BranchesService);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly companySelectionService = inject(CompanySelectionService);
  private readonly permissionService = inject(PermissionService);
  private readonly companiesService = inject(CompaniesService);
  private readonly destroy$ = new Subject<void>();
  readonly i18nService = inject(I18nService);

  readonly searchControl = new FormControl<string>('');
  readonly searchTerm = signal<string>('');
  readonly branches = signal<Branch[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly updatingIds = signal<Set<string>>(new Set());
  readonly companies = signal<Company[]>([]);
  readonly companyOid = signal<string | null>(null);

  readonly canSelectCompany = this.permissionService.isRoot();

  readonly filteredBranches = computed(() => {
    const searchTerm = this.searchTerm().trim().toLowerCase();
    const filtered = this.branches().filter((branch) => {
      const ubication = branch.ubication?.toLowerCase() ?? '';
      const phoneNumber = branch.phoneNumber?.toLowerCase() ?? '';
      return (
        branch.name.toLowerCase().includes(searchTerm) ||
        ubication.includes(searchTerm) ||
        phoneNumber.includes(searchTerm)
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
        this.loadBranches();
      }
    } else {
      this.loadBranches();
    }
  }

  private loadCompanies(): void {
    this.companiesService.getActiveCompanies().subscribe({
      next: (response: ApiResponse<Company[]>) => {
        this.companies.set(response.data ?? []);
      },
      error: () => {
        this.notifications.error(this.i18nService.translate('BRANCH_CATALOG.MESSAGES.ERROR_LOADING_COMPANIES'));
      }
    });
  }

  onCompanySelected(companyOid: string | null): void {
    this.companyOid.set(companyOid);
    this.companySelectionService.select(companyOid);
    if (companyOid || !this.canSelectCompany) {
      this.loadBranches();
    } else {
      this.branches.set([]);
    }
  }

  private loadBranches(): void {
    if (this.isLoading()) {
      return;
    }
    if (this.canSelectCompany && !this.companyOid()) {
      return;
    }

    this.isLoading.set(true);
    const companyOid = this.canSelectCompany ? this.companyOid() ?? undefined : undefined;

    this.branchesService.getBranches(companyOid).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (response: ApiResponse<Branch[]>) => {
        this.branches.set(response.data ?? []);
        this.isLoading.set(false);
      },
      error: () => {
        this.notifications.error(this.i18nService.translate('BRANCH_CATALOG.MESSAGES.ERROR_LOADING'));
        this.isLoading.set(false);
      }
    });
  }

  openCreateDialog(): void {
    const dialogRef = this.dialog.open(BranchDialogComponent, {
      width: '460px',
      data: { mode: 'create' }
    });

    dialogRef.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((saved: boolean | undefined) => {
      if (saved) {
        this.loadBranches();
      }
    });
  }

  openEditDialog(branch: Branch): void {
    const dialogRef = this.dialog.open(BranchDialogComponent, {
      width: '460px',
      data: { mode: 'edit', branch }
    });

    dialogRef.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((saved: boolean | undefined) => {
      if (saved) {
        this.loadBranches();
      }
    });
  }

  openDeleteDialog(branch: Branch): void {
    const companyOid = this.canSelectCompany ? this.companyOid() ?? undefined : undefined;
    const dialogRef = this.dialog.open(DeleteDialogComponent, {
      width: '380px',
      data: {
        titleKey: 'BRANCH_CATALOG.DELETE_DIALOG.TITLE',
        messageKey: 'BRANCH_CATALOG.DELETE_DIALOG.MESSAGE',
        entityName: branch.name,
        cancelKey: 'BRANCH_CATALOG.DELETE_DIALOG.CANCEL',
        confirmKey: 'BRANCH_CATALOG.DELETE_DIALOG.DELETE',
        successMessageKey: 'BRANCH_CATALOG.MESSAGES.DELETED',
        errorMessageKey: 'BRANCH_CATALOG.MESSAGES.ERROR_DELETING',
        deleteFn: () => this.branchesService.deleteBranch(branch.id, companyOid)
      } satisfies DeleteDialogData
    });

    dialogRef.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((deleted: boolean | undefined) => {
      if (deleted) {
        this.loadBranches();
      }
    });
  }

  getStatusBadgeClass(isActive: boolean): string {
    return isActive ? 'status-badge active' : 'status-badge inactive';
  }

  onStatusToggle(branch: Branch, event: MatSlideToggleChange): void {
    const previousValue = branch.isActive;
    const newValue = event.checked;

    if (this.updatingIds().has(branch.id)) {
      event.source.checked = previousValue;
      return;
    }

    event.source.checked = previousValue;

    const dialogRef = openConfirmationDialog(
      this.dialog,
      {
        titleKey: newValue ? 'BRANCH_CATALOG.CONFIRM_ACTIVATE_TITLE' : 'BRANCH_CATALOG.CONFIRM_DEACTIVATE_TITLE',
        messageKey: newValue ? 'BRANCH_CATALOG.CONFIRM_ACTIVATE_MESSAGE' : 'BRANCH_CATALOG.CONFIRM_DEACTIVATE_MESSAGE',
        cancelKey: 'BRANCH_CATALOG.ACTIONS.CANCEL',
        confirmKey: newValue ? 'BRANCH_CATALOG.ACTIONS.ACTIVATE' : 'BRANCH_CATALOG.ACTIONS.DEACTIVATE'
      },
      '420px'
    );

    dialogRef.afterClosed().pipe(takeUntil(this.destroy$)).subscribe((confirmed: boolean | undefined) => {
      if (!confirmed) {
        event.source.checked = previousValue;
        return;
      }

      event.source.checked = newValue;

      this.updatingIds.update((ids) => addPendingId(ids, branch.id));

      const payload: UpdateBranchRequest = { isActive: newValue };
      const companyOid = this.canSelectCompany ? this.companyOid() ?? undefined : undefined;

      this.branchesService.updateBranch(branch.id, payload, companyOid).pipe(
        takeUntil(this.destroy$)
      ).subscribe({
        next: () => {
          this.branches.update((branches) => branches.map((current) =>
            current.id === branch.id ? { ...current, isActive: newValue } : current
          ));
          this.updatingIds.update((ids) => removePendingId(ids, branch.id));
          this.notifications.success(this.i18nService.translate('BRANCH_CATALOG.MESSAGES.STATUS_UPDATED'));
        },
        error: (error) => {
          event.source.checked = previousValue;
          this.updatingIds.update((ids) => removePendingId(ids, branch.id));
          this.notifications.error(extractApiErrorMessage(error, this.i18nService.translate('BRANCH_CATALOG.MESSAGES.ERROR_UPDATING_STATUS')));
        }
      });
    });
  }

  isUpdating(branchId: string): boolean {
    return this.updatingIds().has(branchId);
  }

  isCreateDisabled(): boolean {
    return this.canSelectCompany && !this.companyOid();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
