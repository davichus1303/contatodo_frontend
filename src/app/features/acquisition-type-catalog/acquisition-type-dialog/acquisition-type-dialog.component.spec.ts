import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { of, throwError } from 'rxjs';
import { AcquisitionTypeDialogComponent, AcquisitionTypeDialogData } from './acquisition-type-dialog.component';
import { AcquisitionTypeService } from '@core/application/acquisition-types/acquisition-type.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { I18nService } from '@core/i18n/i18n.service';
import { AcquisitionType } from '@core/domain/models/acquisition-type.model';
import { CreateAcquisitionTypeRequest, UpdateAcquisitionTypeRequest } from '@core/application/dto/acquisition-type-request.dto';

describe('AcquisitionTypeDialogComponent', () => {
  let component: AcquisitionTypeDialogComponent;
  let fixture: ComponentFixture<AcquisitionTypeDialogComponent>;
  let createSpy: jasmine.Spy;
  let updateSpy: jasmine.Spy;
  let successSpy: jasmine.Spy;
  let errorSpy: jasmine.Spy;
  let closeSpy: jasmine.Spy;

  const acquisitionType: AcquisitionType = {
    id: 't1',
    name: 'Mercancia',
    description: 'Compra de mercancía',
    affectsInventory: true,
    isActive: true,
    isDeleted: false,
    createdDate: '2026-01-01',
    updatedDate: '2026-01-01'
  };

  function configure(
    data: AcquisitionTypeDialogData,
    options: { isRoot?: boolean; selectedCompanyOid?: string | null } = {}
  ): void {
    const isRoot = options.isRoot ?? false;

    TestBed.configureTestingModule({
      imports: [AcquisitionTypeDialogComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: closeSpy } },
        {
          provide: AcquisitionTypeService,
          useValue: {
            createAcquisitionType: createSpy,
            updateAcquisitionType: updateSpy
          }
        },
        {
          provide: CompanySelectionService,
          useValue: { companyOid: () => options.selectedCompanyOid ?? null, select: () => undefined }
        },
        { provide: PermissionService, useValue: { isRoot: () => isRoot } },
        { provide: NotificationService, useValue: { success: successSpy, error: errorSpy } },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        provideAnimationsAsync()
      ]
    });

    fixture = TestBed.createComponent(AcquisitionTypeDialogComponent);
    component = fixture.componentInstance;
    spyOn(MatDialog.prototype, 'open').and.returnValue({ afterClosed: () => of(true) } as never);
    fixture.detectChanges();
  }

  beforeEach(() => {
    createSpy = jasmine.createSpy('createAcquisitionType');
    updateSpy = jasmine.createSpy('updateAcquisitionType');
    successSpy = jasmine.createSpy('success');
    errorSpy = jasmine.createSpy('error');
    closeSpy = jasmine.createSpy('close');
  });

  describe('in create mode as a company user', () => {
    beforeEach(() => {
      configure({ mode: 'create' });
    });

    it('should create', () => {
      expect(component).toBeTruthy();
    });

    it('should not create when the form is invalid', () => {
      component.submit();

      expect(createSpy).not.toHaveBeenCalled();
      expect(closeSpy).not.toHaveBeenCalled();
    });

    it('should create the type without a company and close on success', () => {
      component.form.controls.name.setValue('  Mercancia  ');
      component.form.controls.description.setValue('Compra');
      component.form.controls.affectsInventory.setValue(true);
      createSpy.and.returnValue(of({ status: 200, message: 'OK', data: acquisitionType }));

      component.submit();

      const expected: CreateAcquisitionTypeRequest = {
        name: 'Mercancia',
        description: 'Compra',
        affectsInventory: true,
        companyOid: undefined
      };
      expect(createSpy).toHaveBeenCalledWith(expected);
      expect(successSpy).toHaveBeenCalled();
      expect(closeSpy).toHaveBeenCalledWith(true);
    });
  });

  describe('in create mode as a root user', () => {
    beforeEach(() => {
      configure({ mode: 'create' }, { isRoot: true, selectedCompanyOid: 'company-9' });
    });

    it('should send the shared company selection in the payload', () => {
      component.form.controls.name.setValue('Mercancia');
      createSpy.and.returnValue(of({ status: 200, message: 'OK', data: acquisitionType }));

      component.submit();

      const expected: CreateAcquisitionTypeRequest = {
        name: 'Mercancia',
        description: undefined,
        affectsInventory: false,
        companyOid: 'company-9'
      };
      expect(createSpy).toHaveBeenCalledWith(expected);
      expect(closeSpy).toHaveBeenCalledWith(true);
    });
  });

  describe('in edit mode', () => {
    beforeEach(() => {
      configure({ mode: 'edit', acquisitionType });
    });

    it('should prefill the form from the acquisition type', () => {
      expect(component.form.controls.name.value).toBe('Mercancia');
      expect(component.form.controls.description.value).toBe('Compra de mercancía');
      expect(component.form.controls.affectsInventory.value).toBeTrue();
    });

    it('should update the type and close on success', () => {
      component.form.controls.name.setValue('Mercancia mayorista');
      updateSpy.and.returnValue(of({ status: 200, message: 'OK', data: acquisitionType }));

      component.submit();

      const expected: UpdateAcquisitionTypeRequest = {
        name: 'Mercancia mayorista',
        description: 'Compra de mercancía',
        affectsInventory: true,
        companyOid: undefined
      };
      expect(updateSpy).toHaveBeenCalledWith('t1', expected);
      expect(closeSpy).toHaveBeenCalledWith(true);
    });

    it('should notify the error and keep the dialog open when the update fails', () => {
      component.form.controls.name.setValue('Otro nombre');
      updateSpy.and.returnValue(throwError(() => ({ error: { message: 'boom' } })));

      component.submit();

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(closeSpy).not.toHaveBeenCalled();
      expect(component.isSaving()).toBeFalse();
    });
  });
});
