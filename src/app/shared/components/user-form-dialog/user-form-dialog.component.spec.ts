import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSelectModule } from '@angular/material/select';
import { UserFormDialogComponent } from './user-form-dialog.component';
import { UsersService } from '@core/application/users/users.service';
import { RolesService } from '@core/application/roles/roles.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { BranchesService } from '@core/application/branches/branches.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { Role } from '@core/domain/models/role.model';
import { Branch } from '@core/domain/models/branch.model';
import { Company } from '@core/domain/models/company.model';
import { UserFormDialogData, UserFormDialogLabels } from '@shared/interfaces/user-form-dialog.interfaces';
import { UserRequest } from '@core/application/dto/user-request.dto';
import { User } from '@core/domain/models/user.model';

describe('UserFormDialogComponent', () => {
  let component: UserFormDialogComponent;
  let fixture: ComponentFixture<UserFormDialogComponent>;
  let createUserSpy: jasmine.Spy;
  let updateUserSpy: jasmine.Spy;
  let getRolesSpy: jasmine.Spy;
  let getCompaniesSpy: jasmine.Spy;
  let getBranchesSpy: jasmine.Spy;
  let successSpy: jasmine.Spy;
  let errorSpy: jasmine.Spy;
  let closeSpy: jasmine.Spy;

  const labels: UserFormDialogLabels = {
    title: 'Nuevo usuario',
    userNameLabel: 'Nombre de usuario',
    userNamePlaceholder: 'Ej. jperez',
    fullNameLabel: 'Nombre completo',
    fullNamePlaceholder: 'Ej. Juan Pérez',
    emailLabel: 'Correo electrónico',
    emailPlaceholder: 'Ej. juan@empresa.com',
    phoneLabel: 'Teléfono',
    phonePlaceholder: 'Ej. 987654321',
    roleLabel: 'Rol',
    rolePlaceholder: 'Selecciona un rol',
    companyLabel: 'Compañía',
    companyPlaceholder: 'Selecciona una compañía',
    branchLabel: 'Sucursal',
    branchPlaceholder: 'Selecciona una sucursal',
    branchRequired: 'requerido',
    branchesError: 'error sucursales',
    passwordLabel: 'Contraseña',
    passwordPlaceholder: 'Contraseña generada',
    passwordEditPlaceholder: 'Nueva contraseña (opcional)',
    passwordGeneratedHint: 'Contraseña generada automáticamente',
    temporaryPasswordNote: 'La contraseña es temporal',
    cancel: 'Cancelar',
    save: 'Guardar',
    userNameRequired: 'requerido',
    fullNameRequired: 'requerido',
    emailRequired: 'requerido',
    emailInvalid: 'inválido',
    roleRequired: 'requerido',
    passwordRequired: 'requerido',
    rolesError: 'error roles',
    createdMessage: 'Usuario creado',
    createError: 'error creación',
    updatedMessage: 'Usuario actualizado',
    updateError: 'error actualización'
  };

  const userToEdit: User = {
    id: 'u1',
    userName: 'david',
    email: 'david@example.com',
    name: 'David Contado',
    phoneNumber: '987654321',
    companyOid: undefined,
    createdDate: '2026-01-01',
    updatedDate: '2026-01-01',
    active: true,
    role: {
      id: 'r1',
      name: 'Admin',
      permissions: [],
      isDeleted: false,
      isActive: true,
      createdDate: '2026-01-01',
      updatedDate: '2026-01-01',
      byUserOid: 'user-1'
    }
  };

  const rolesData: Role[] = [
    {
      id: 'r1',
      name: 'Admin',
      permissions: [],
      isDeleted: false,
      isActive: true,
      createdDate: '2026-01-01',
      updatedDate: '2026-01-01',
      byUserOid: 'user-1'
    },
    {
      id: 'r2',
      name: 'Vendedor',
      permissions: [],
      isDeleted: false,
      isActive: true,
      createdDate: '2026-01-01',
      updatedDate: '2026-01-01',
      byUserOid: 'user-1'
    }
  ];

  const companiesData: Company[] = [
    {
      id: 'c1',
      name: 'Empresa 1',
      isActive: true,
      isDeleted: false
    },
    {
      id: 'c2',
      name: 'Empresa 2',
      isActive: true,
      isDeleted: false
    }
  ];

  const branchesData: Branch[] = [
    {
      id: 'b1',
      name: 'Matriz',
      isDelete: false,
      isActive: true
    },
    {
      id: 'b2',
      name: 'Sucursal Norte',
      isDelete: false,
      isActive: true
    }
  ];

  function configureDialog(data: UserFormDialogData): void {
    TestBed.configureTestingModule({
      imports: [UserFormDialogComponent, MatSelectModule],
      providers: [
        { provide: MatDialogRef, useValue: { close: closeSpy } },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: UsersService, useValue: { createUser: createUserSpy, updateUser: updateUserSpy } },
        { provide: RolesService, useValue: { getRoles: getRolesSpy } },
        { provide: CompaniesService, useValue: { getCompanies: getCompaniesSpy } },
        { provide: BranchesService, useValue: { getBranches: getBranchesSpy } },
        { provide: NotificationService, useValue: { success: successSpy, error: errorSpy } },
        provideAnimationsAsync()
      ]
    });

    fixture = TestBed.createComponent(UserFormDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    createUserSpy = jasmine.createSpy('createUser').and.returnValue(of({ status: 200, message: 'OK', data: null }));
    updateUserSpy = jasmine.createSpy('updateUser').and.returnValue(of({ status: 200, message: 'OK', data: null }));
    getRolesSpy = jasmine.createSpy('getRoles').and.returnValue(of({ status: 200, message: 'OK', data: rolesData }));
    getCompaniesSpy = jasmine.createSpy('getCompanies').and.returnValue(of({ status: 200, message: 'OK', data: companiesData }));
    getBranchesSpy = jasmine.createSpy('getBranches').and.returnValue(of({ status: 200, message: 'OK', data: [] }));
    successSpy = jasmine.createSpy('success');
    errorSpy = jasmine.createSpy('error');
    closeSpy = jasmine.createSpy('close');
  });

  it('should load the roles into the select', () => {
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });

    expect(getRolesSpy).toHaveBeenCalled();
    expect(component.roles.length).toBe(2);
    expect(component.isLoadingRoles).toBeFalse();
  });

  it('should load the companies into the select', () => {
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });

    expect(getCompaniesSpy).toHaveBeenCalled();
    expect(component.companies.length).toBe(2);
    expect(component.isLoadingCompanies).toBeFalse();
  });

  it('should prefill the password with a generated one when opened from the users module', () => {
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });

    expect(component.generatePassword).toBeTrue();
    expect(component.showTemporaryPasswordNote).toBeTrue();
    expect(component.form.controls.password.value.length).toBeGreaterThanOrEqual(8);
  });

  it('should preselect the given company when opened in create mode', () => {
    configureDialog({
      generatePassword: true,
      showTemporaryPasswordNote: true,
      companyOid: 'c1',
      labels
    });

    expect(component.isEditMode).toBeFalse();
    expect(component.form.controls.companyOid.value).toBe('c1');
  });

  it('should create the user in the preselected company', () => {
    configureDialog({
      generatePassword: true,
      showTemporaryPasswordNote: true,
      companyOid: 'c1',
      labels
    });

    component.form.controls.userName.setValue('jperez');
    component.form.controls.name.setValue('Juan Perez');
    component.form.controls.email.setValue('juan@empresa.com');
    component.form.controls.roleId.setValue('r2');
    component.form.controls.password.setValue('Clave123!');

    component.submit();

    expect(createUserSpy).toHaveBeenCalledWith(jasmine.objectContaining({ companyOid: 'c1' }));
  });

  it('should keep the company of the edited user over the given company', () => {
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: { ...userToEdit, companyOid: 'c3' },
      companyOid: 'c1',
      labels
    });

    expect(component.form.controls.companyOid.value).toBe('c3');
  });

  it('should not suggest a random password when opened without the flag', () => {
    configureDialog({ generatePassword: false, showTemporaryPasswordNote: false, labels });

    expect(component.generatePassword).toBeFalse();
    expect(component.form.controls.password.value).toBe('');
  });

  it('should close without creating anything when cancelled', () => {
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });

    component.cancel();

    expect(closeSpy).toHaveBeenCalled();
    expect(createUserSpy).not.toHaveBeenCalled();
  });

  it('should not create the user when the form is invalid', () => {
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });

    component.submit();

    expect(createUserSpy).not.toHaveBeenCalled();
    expect(component.form.controls.userName.touched).toBeTrue();
  });

  it('should build the user object from the form and create it through the endpoint', () => {
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });

    component.form.controls.userName.setValue('  jperez  ');
    component.form.controls.name.setValue('Juan Pérez');
    component.form.controls.email.setValue('juan@empresa.com');
    component.form.controls.phoneNumber.setValue(' 987654321 ');
    component.form.controls.roleId.setValue('r2');
    component.form.controls.companyOid.setValue('c2');
    component.form.controls.password.setValue('Clave123!');

    component.submit();

    const expected: UserRequest = {
      userName: 'jperez',
      name: 'Juan Pérez',
      email: 'juan@empresa.com',
      phoneNumber: '987654321',
      roleId: 'r2',
      password: 'Clave123!',
      companyOid: 'c2'
    };
    expect(createUserSpy).toHaveBeenCalledWith(expected);
    expect(successSpy).toHaveBeenCalledWith('Usuario creado');
    expect(closeSpy).toHaveBeenCalledWith(true);
  });

  it('should notify the error and stay open when creation fails', () => {
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });
    createUserSpy.and.returnValue(throwError(() => ({ status: 500 })));

    component.form.controls.userName.setValue('jperez');
    component.form.controls.name.setValue('Juan Pérez');
    component.form.controls.email.setValue('juan@empresa.com');
    component.form.controls.roleId.setValue('r1');
    component.form.controls.password.setValue('Clave123!');

    component.submit();

    expect(errorSpy).toHaveBeenCalled();
    expect(closeSpy).not.toHaveBeenCalled();
    expect(component.isSaving).toBeFalse();
  });

  it('should prefill the form from the user when opened in edit mode', () => {
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: userToEdit,
      labels
    });

    expect(component.isEditMode).toBeTrue();
    expect(component.form.controls.userName.value).toBe('david');
    expect(component.form.controls.name.value).toBe('David Contado');
    expect(component.form.controls.email.value).toBe('david@example.com');
    expect(component.form.controls.phoneNumber.value).toBe('987654321');
    expect(component.form.controls.roleId.value).toBe('r1');
    expect(component.form.controls.companyOid.value).toBe('');
    expect(component.form.controls.password.value).toBe('');
  });

  it('should keep the submit disabled until a field changes in edit mode', () => {
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: userToEdit,
      labels
    });

    expect(component.hasChanges).toBeFalse();
    expect(component.isSubmitDisabled).toBeTrue();

    component.form.controls.name.setValue('David Actualizado');

    expect(component.hasChanges).toBeTrue();
    expect(component.isSubmitDisabled).toBeFalse();
  });

  it('should not update the user when nothing changed in edit mode', () => {
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: userToEdit,
      labels
    });

    component.submit();

    expect(updateUserSpy).not.toHaveBeenCalled();
  });

  it('should update the user without a password when it is left empty', () => {
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: userToEdit,
      labels
    });
    component.form.controls.name.setValue('  David Actualizado  ');

    component.submit();

    const expected: Partial<UserRequest> = {
      userName: 'david',
      name: 'David Actualizado',
      email: 'david@example.com',
      phoneNumber: '987654321',
      roleId: 'r1',
      companyOid: undefined
    };
    expect(updateUserSpy).toHaveBeenCalledWith('u1', expected);
    expect(successSpy).toHaveBeenCalledWith('Usuario actualizado');
    expect(closeSpy).toHaveBeenCalledWith(true);
  });

  it('should include the password in the update payload when the user types one', () => {
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: userToEdit,
      labels
    });
    component.form.controls.password.setValue('Clave123!');

    component.submit();

    const expected: Partial<UserRequest> = {
      userName: 'david',
      name: 'David Contado',
      email: 'david@example.com',
      phoneNumber: '987654321',
      roleId: 'r1',
      companyOid: undefined,
      password: 'Clave123!'
    };
    expect(updateUserSpy).toHaveBeenCalledWith('u1', expected);
  });

  it('should detect and send a phone number change in edit mode', () => {
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: userToEdit,
      labels
    });

    expect(component.hasChanges).toBeFalse();

    component.form.controls.phoneNumber.setValue(' 999888777 ');

    expect(component.hasChanges).toBeTrue();
    expect(component.isSubmitDisabled).toBeFalse();

    component.submit();

    const expected: Partial<UserRequest> = {
      userName: 'david',
      name: 'David Contado',
      email: 'david@example.com',
      phoneNumber: '999888777',
      roleId: 'r1',
      companyOid: undefined
    };
    expect(updateUserSpy).toHaveBeenCalledWith('u1', expected);
  });

  it('should detect and send a company change in edit mode', () => {
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: userToEdit,
      labels
    });

    expect(component.hasChanges).toBeFalse();

    component.form.controls.companyOid.setValue('c2');

    expect(component.hasChanges).toBeTrue();
    expect(component.isSubmitDisabled).toBeFalse();

    component.submit();

    const expected: Partial<UserRequest> = {
      userName: 'david',
      name: 'David Contado',
      email: 'david@example.com',
      phoneNumber: '987654321',
      roleId: 'r1',
      companyOid: 'c2'
    };
    expect(updateUserSpy).toHaveBeenCalledWith('u1', expected);
  });

  it('should notify the error and stay open when the update fails', () => {
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: userToEdit,
      labels
    });
    updateUserSpy.and.returnValue(throwError(() => ({ status: 500 })));
    component.form.controls.email.setValue('nuevo@example.com');

    component.submit();

    expect(errorSpy).toHaveBeenCalled();
    expect(closeSpy).not.toHaveBeenCalled();
    expect(component.isSaving).toBeFalse();
  });

  it('should load the branches of the given company', () => {
    getBranchesSpy.and.returnValue(of({ status: 200, message: 'OK', data: branchesData }));
    configureDialog({
      generatePassword: true,
      showTemporaryPasswordNote: true,
      companyOid: 'c1',
      labels
    });

    expect(getBranchesSpy).toHaveBeenCalledWith('c1');
    expect(component.branches.length).toBe(2);
    expect(component.isLoadingBranches).toBeFalse();
  });

  it('should load the branches of the edited user company in edit mode', () => {
    getBranchesSpy.and.returnValue(of({ status: 200, message: 'OK', data: branchesData }));
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: { ...userToEdit, companyOid: 'c2' },
      labels
    });

    expect(getBranchesSpy).toHaveBeenCalledWith('c2');
  });

  it('should leave the branch optional when the company has no branches', () => {
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });

    expect(component.form.controls.branchOid.hasError('required')).toBeFalse();
  });

  it('should require a branch when the company has branches', () => {
    getBranchesSpy.and.returnValue(of({ status: 200, message: 'OK', data: branchesData }));
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });

    expect(component.form.controls.branchOid.hasError('required')).toBeTrue();

    component.form.controls.userName.setValue('jperez');
    component.form.controls.name.setValue('Juan Perez');
    component.form.controls.email.setValue('juan@empresa.com');
    component.form.controls.roleId.setValue('r2');
    component.form.controls.password.setValue('Clave123!');

    component.submit();

    expect(createUserSpy).not.toHaveBeenCalled();
  });

  it('should send the selected branch when creating the user', () => {
    getBranchesSpy.and.returnValue(of({ status: 200, message: 'OK', data: branchesData }));
    configureDialog({ generatePassword: true, showTemporaryPasswordNote: true, labels });

    component.form.controls.userName.setValue('jperez');
    component.form.controls.name.setValue('Juan Perez');
    component.form.controls.email.setValue('juan@empresa.com');
    component.form.controls.roleId.setValue('r2');
    component.form.controls.branchOid.setValue('b2');
    component.form.controls.password.setValue('Clave123!');

    component.submit();

    expect(createUserSpy).toHaveBeenCalledWith(jasmine.objectContaining({ branch: { oid: 'b2' } }));
  });

  it('should prefill the branch of the edited user', () => {
    getBranchesSpy.and.returnValue(of({ status: 200, message: 'OK', data: branchesData }));
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: { ...userToEdit, branch: { oid: 'b1', name: 'Matriz' }, branchOid: 'b1' },
      labels
    });

    expect(component.form.controls.branchOid.value).toBe('b1');
    expect(component.hasChanges).toBeFalse();
  });

  it('should send the branch only when it changed in edit mode', () => {
    getBranchesSpy.and.returnValue(of({ status: 200, message: 'OK', data: branchesData }));
    configureDialog({
      generatePassword: false,
      showTemporaryPasswordNote: false,
      user: { ...userToEdit, branch: { oid: 'b1', name: 'Matriz' }, branchOid: 'b1' },
      labels
    });

    component.form.controls.name.setValue('David Actualizado');
    component.submit();

    const unchangedPayload = updateUserSpy.calls.mostRecent().args[1] as Partial<UserRequest>;
    expect(unchangedPayload.branch).toBeUndefined();

    updateUserSpy.calls.reset();
    component.form.controls.branchOid.setValue('b2');
    component.submit();

    const changedPayload = updateUserSpy.calls.mostRecent().args[1] as Partial<UserRequest>;
    expect(changedPayload.branch).toEqual({ oid: 'b2' });
  });
});