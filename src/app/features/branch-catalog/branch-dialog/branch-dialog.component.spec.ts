import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { of } from 'rxjs';
import { BranchDialogComponent, BranchDialogData } from './branch-dialog.component';
import { I18nService } from '@core/i18n/i18n.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { BranchesService } from '@core/application/branches/branches.service';
import { ProductsService } from '@core/application/products/products.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { Branch } from '@core/domain/models/branch.model';

describe('BranchDialogComponent', () => {
  let component: BranchDialogComponent;
  let fixture: ComponentFixture<BranchDialogComponent>;
  let branchesServiceSpy: jasmine.SpyObj<BranchesService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let closeSpy: jasmine.Spy;

  const branch: Branch = {
    id: 'b1',
    name: 'Sucursal Norte',
    ubication: 'Lima',
    phoneNumber: '987654321',
    companyOid: 'company-1',
    isDelete: false,
    isActive: true
  };

  function configure(data: BranchDialogData, isRoot: boolean, selectedCompanyOid: string | null): void {
    TestBed.configureTestingModule({
      imports: [BranchDialogComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: closeSpy } },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        { provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['success', 'error']) },
        { provide: BranchesService, useValue: branchesServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: PermissionService, useValue: { isRoot: () => isRoot } },
        { provide: CompanySelectionService, useValue: { companyOid: () => selectedCompanyOid } },
        provideAnimationsAsync()
      ]
    });

    fixture = TestBed.createComponent(BranchDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    spyOn(MatDialog.prototype, 'open').and.returnValue({ afterClosed: () => of(true) } as never);
  }

  beforeEach(() => {
    closeSpy = jasmine.createSpy('close');
    branchesServiceSpy = jasmine.createSpyObj<BranchesService>(
      'BranchesService',
      ['createBranch', 'updateBranch']
    );
    productsServiceSpy = jasmine.createSpyObj<ProductsService>(
      'ProductsService',
      ['hasProductOutOfBranch']
    );
    branchesServiceSpy.updateBranch.and.returnValue(of({ status: 200, message: 'ok', data: branch }));
    branchesServiceSpy.createBranch.and.returnValue(of({ status: 200, message: 'ok', data: branch }));
    productsServiceSpy.hasProductOutOfBranch.and.returnValue(of({ status: 200, message: 'ok', data: true }));
  });

  describe('in edit mode', () => {
    it('should not check products out of branch', () => {
      configure({ mode: 'edit', branch }, true, 'company-1');

      expect(productsServiceSpy.hasProductOutOfBranch).not.toHaveBeenCalled();
    });

    it('should send the trimmed fields and the selected company so a root session can update the branch', () => {
      configure({ mode: 'edit', branch }, true, 'company-1');
      component.form.controls.name.setValue('  Sucursal Sur  ');
      component.form.controls.ubication.setValue('  Cusco  ');
      component.form.controls.phoneNumber.setValue('  111  ');

      component.submit();

      expect(branchesServiceSpy.updateBranch).toHaveBeenCalledWith(
        'b1',
        { name: 'Sucursal Sur', ubication: 'Cusco', phoneNumber: '111' },
        'company-1'
      );
    });

    it('should omit the company when the session already carries it', () => {
      configure({ mode: 'edit', branch }, false, null);
      component.form.controls.name.setValue('Sucursal Norte');

      component.submit();

      expect(branchesServiceSpy.updateBranch).toHaveBeenCalledWith(
        'b1',
        { name: 'Sucursal Norte', ubication: 'Lima', phoneNumber: '987654321' },
        undefined
      );
    });
  });

  describe('in create mode', () => {
    it('should check products out of branch on open', () => {
      configure({ mode: 'create' }, true, 'company-1');

      expect(productsServiceSpy.hasProductOutOfBranch).toHaveBeenCalledWith('company-1');
      expect(component.showTransferToggle()).toBeTrue();
    });

    it('should hide transfer toggle when there are no products out of branch', () => {
      productsServiceSpy.hasProductOutOfBranch.and.returnValue(of({ status: 200, message: 'ok', data: false }));
      configure({ mode: 'create' }, true, 'company-1');

      expect(component.showTransferToggle()).toBeFalse();
    });

    it('should send the fields together with the selected company', () => {
      configure({ mode: 'create' }, true, 'company-1');
      component.form.controls.name.setValue('  Sucursal Norte  ');
      component.form.controls.ubication.setValue('  Lima  ');
      component.form.controls.phoneNumber.setValue('  987654321  ');

      component.submit();

      expect(branchesServiceSpy.createBranch).toHaveBeenCalledWith({
        name: 'Sucursal Norte',
        ubication: 'Lima',
        phoneNumber: '987654321',
        companyOid: 'company-1',
        transferProducts: false
      });
    });

    it('should omit the company when the session already carries it', () => {
      configure({ mode: 'create' }, false, null);
      component.form.controls.name.setValue('Sucursal Norte');

      component.submit();

      expect(branchesServiceSpy.createBranch).toHaveBeenCalledWith({
        name: 'Sucursal Norte',
        ubication: '',
        phoneNumber: '',
        companyOid: undefined,
        transferProducts: false
      });
    });

    it('should send transferProducts true when the toggle is enabled', () => {
      configure({ mode: 'create' }, true, 'company-1');
      component.form.controls.name.setValue('Sucursal Norte');
      component.form.controls.transferProducts.setValue(true);

      component.submit();

      expect(branchesServiceSpy.createBranch).toHaveBeenCalledWith({
        name: 'Sucursal Norte',
        ubication: '',
        phoneNumber: '',
        companyOid: 'company-1',
        transferProducts: true
      });
    });
  });

  it('should not submit an invalid form', () => {
    configure({ mode: 'create' }, false, null);
    component.form.controls.name.setValue('   ');

    component.submit();

    expect(branchesServiceSpy.createBranch).not.toHaveBeenCalled();
  });
});
