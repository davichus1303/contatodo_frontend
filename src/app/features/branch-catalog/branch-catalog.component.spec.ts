import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { BranchCatalogComponent } from './branch-catalog.component';
import { BranchDialogComponent } from './branch-dialog/branch-dialog.component';
import { DeleteDialogComponent } from '@shared/components/delete-dialog/delete-dialog.component';
import { BranchesService } from '@core/application/branches/branches.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { I18nService } from '@core/i18n/i18n.service';
import { Branch } from '@core/domain/models/branch.model';
import { Company } from '@core/domain/models/company.model';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { PermissionService } from '@core/application/permissions/permission.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';

describe('BranchCatalogComponent', () => {
  let component: BranchCatalogComponent;
  let fixture: ComponentFixture<BranchCatalogComponent>;
  let getBranchesSpy: jasmine.Spy;
  let updateBranchSpy: jasmine.Spy;
  let getActiveCompaniesSpy: jasmine.Spy;
  let selectCompanySpy: jasmine.Spy;
  let successSpy: jasmine.Spy;
  let errorSpy: jasmine.Spy;
  let translateSpy: jasmine.Spy;
  let dialogOpenSpy: jasmine.Spy;

  const branches: Branch[] = [
    {
      id: 'b1',
      name: 'Sucursal Norte',
      ubication: 'Lima',
      phoneNumber: '987654321',
      companyOid: 'company-1',
      isDelete: false,
      isActive: true
    },
    {
      id: 'b2',
      name: 'Sucursal Sur',
      ubication: 'Cusco',
      phoneNumber: '111222333',
      companyOid: 'company-1',
      isDelete: false,
      isActive: false
    }
  ];

  const branchesResponse: ApiResponse<Branch[]> = {
    status: 200,
    message: 'OK',
    data: branches
  };

  const companiesResponse: ApiResponse<Company[]> = {
    status: 200,
    message: 'OK',
    data: [
      {
        id: 'company-1',
        name: 'Acme',
        isActive: true,
        isDeleted: false
      }
    ]
  };

  beforeEach(() => {
    getBranchesSpy = jasmine.createSpy('getBranches').and.returnValue(of(branchesResponse));
    updateBranchSpy = jasmine.createSpy('updateBranch').and.returnValue(of({
      status: 200,
      message: 'OK',
      data: branches[0]
    } as ApiResponse<Branch>));
    getActiveCompaniesSpy = jasmine.createSpy('getActiveCompanies').and.returnValue(of(companiesResponse));
    selectCompanySpy = jasmine.createSpy('select');
    successSpy = jasmine.createSpy('success');
    errorSpy = jasmine.createSpy('error');
    translateSpy = jasmine.createSpy('translate').and.callFake((key: string) => key);
    dialogOpenSpy = jasmine.createSpy('open').and.returnValue({
      afterClosed: () => of(false)
    });

    TestBed.configureTestingModule({
      imports: [BranchCatalogComponent],
      providers: [
        {
          provide: BranchesService,
          useValue: { getBranches: getBranchesSpy, updateBranch: updateBranchSpy }
        },
        { provide: CompaniesService, useValue: { getActiveCompanies: getActiveCompaniesSpy } },
        { provide: NotificationService, useValue: { success: successSpy, error: errorSpy } },
        { provide: I18nService, useValue: { translate: translateSpy } },
        { provide: PermissionService, useValue: { isRoot: () => false, hasAccessByLink: () => of(true) } },
        {
          provide: CompanySelectionService,
          useValue: { companyOid: () => null, select: selectCompanySpy }
        },
        provideAnimationsAsync()
      ]
    });

    TestBed.overrideComponent(BranchCatalogComponent, {
      add: { providers: [{ provide: MatDialog, useValue: { open: dialogOpenSpy } }] }
    });

    fixture = TestBed.createComponent(BranchCatalogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load the branches on init', () => {
    expect(getBranchesSpy).toHaveBeenCalledTimes(1);
    expect(getBranchesSpy).toHaveBeenCalledWith(undefined);
    expect(component.branches().length).toBe(2);
    expect(component.isLoading()).toBeFalse();
  });

  it('should filter by a partial term across every searchable field and sort by name', () => {
    component.searchControl.setValue('norte');
    expect(component.filteredBranches().map((branch) => branch.name)).toEqual(['Sucursal Norte']);

    component.searchControl.setValue('cusco');
    expect(component.filteredBranches().map((branch) => branch.name)).toEqual(['Sucursal Sur']);

    component.searchControl.setValue('111222');
    expect(component.filteredBranches().map((branch) => branch.name)).toEqual(['Sucursal Sur']);

    component.searchControl.setValue('   ');
    expect(component.filteredBranches().map((branch) => branch.name)).toEqual(['Sucursal Norte', 'Sucursal Sur']);
  });

  it('should expose the status badge class from the active flag', () => {
    expect(component.getStatusBadgeClass(true)).toBe('status-badge active');
    expect(component.getStatusBadgeClass(false)).toBe('status-badge inactive');
  });

  it('should enable the create action when no company selection is required', () => {
    expect(component.isCreateDisabled()).toBeFalse();
  });

  it('should open the create dialog and reload when a branch is saved', () => {
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(true) });
    getBranchesSpy.calls.reset();

    component.openCreateDialog();

    expect(dialogOpenSpy.calls.mostRecent().args[0]).toBe(BranchDialogComponent);
    expect(dialogOpenSpy.calls.mostRecent().args[1].data.mode).toBe('create');
    expect(getBranchesSpy).toHaveBeenCalledTimes(1);
  });

  it('should open the edit dialog prefilled with the selected branch and reload when saved', () => {
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(true) });
    getBranchesSpy.calls.reset();
    const branch = component.branches()[0];

    component.openEditDialog(branch);

    expect(dialogOpenSpy.calls.mostRecent().args[0]).toBe(BranchDialogComponent);
    expect(dialogOpenSpy.calls.mostRecent().args[1].data.mode).toBe('edit');
    expect(dialogOpenSpy.calls.mostRecent().args[1].data.branch).toBe(branch);
    expect(getBranchesSpy).toHaveBeenCalledTimes(1);
  });

  it('should open the delete dialog with the selected branch and reload when deleted', () => {
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(true) });
    getBranchesSpy.calls.reset();
    const branch = component.branches()[0];

    component.openDeleteDialog(branch);

    expect(dialogOpenSpy.calls.mostRecent().args[0]).toBe(DeleteDialogComponent);
    const data = dialogOpenSpy.calls.mostRecent().args[1].data;
    expect(data.entityName).toBe(branch.name);
    expect(data.titleKey).toBe('BRANCH_CATALOG.DELETE_DIALOG.TITLE');
    expect(typeof data.deleteFn).toBe('function');
    expect(getBranchesSpy).toHaveBeenCalledTimes(1);
  });

  it('should not reload when the delete dialog is cancelled', () => {
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(false) });
    getBranchesSpy.calls.reset();

    component.openDeleteDialog(component.branches()[0]);

    expect(getBranchesSpy).not.toHaveBeenCalled();
  });

  it('should update the status after confirming the toggle', () => {
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(true) });
    const branch = component.branches()[0];
    const event = { checked: false, source: { checked: true } } as unknown as MatSlideToggleChange;

    component.onStatusToggle(branch, event);

    expect(dialogOpenSpy).toHaveBeenCalledTimes(1);
    expect(dialogOpenSpy.calls.mostRecent().args[1].data.confirmKey).toBe('BRANCH_CATALOG.ACTIONS.DEACTIVATE');
    expect(updateBranchSpy).toHaveBeenCalledWith('b1', { isActive: false }, undefined);
    expect(component.branches()[0].isActive).toBeFalse();
    expect(successSpy).toHaveBeenCalledTimes(1);
    expect(component.isUpdating('b1')).toBeFalse();
  });

  it('should activate a branch when the toggle is checked', () => {
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(true) });
    const branch = component.branches()[1];
    const event = { checked: true, source: { checked: false } } as unknown as MatSlideToggleChange;

    component.onStatusToggle(branch, event);

    expect(dialogOpenSpy.calls.mostRecent().args[1].data.confirmKey).toBe('BRANCH_CATALOG.ACTIONS.ACTIVATE');
    expect(updateBranchSpy).toHaveBeenCalledWith('b2', { isActive: true }, undefined);
  });

  it('should not update when the status confirmation is cancelled', () => {
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(false) });
    const branch = component.branches()[0];
    const event = { checked: false, source: { checked: true } } as unknown as MatSlideToggleChange;

    component.onStatusToggle(branch, event);

    expect(updateBranchSpy).not.toHaveBeenCalled();
    expect(event.source.checked).toBeTrue();
  });

  it('should notify an error and clear the pending state when the status update fails', () => {
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(true) });
    updateBranchSpy.and.returnValue(throwError(() => ({ status: 500 })));
    const event = { checked: false, source: { checked: true } } as unknown as MatSlideToggleChange;

    component.onStatusToggle(component.branches()[0], event);

    expect(errorSpy).toHaveBeenCalled();
    expect(component.isUpdating('b1')).toBeFalse();
  });

  it('should notify an error and stop loading when the request fails', () => {
    getBranchesSpy.and.returnValue(throwError(() => ({ status: 500 })));

    component.onCompanySelected('company-1');

    expect(errorSpy).toHaveBeenCalled();
    expect(component.isLoading()).toBeFalse();
  });

  it('should store the selected company and reload when a company is chosen', () => {
    getBranchesSpy.calls.reset();

    component.onCompanySelected('company-1');

    expect(selectCompanySpy).toHaveBeenCalledWith('company-1');
    expect(component.companyOid()).toBe('company-1');
    expect(getBranchesSpy).toHaveBeenCalledTimes(1);
  });
});
