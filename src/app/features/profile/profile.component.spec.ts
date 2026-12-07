import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ProfileComponent } from './profile.component';
import { UsersService } from '@core/application/users/users.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { I18nService } from '@core/i18n/i18n.service';
import { User } from '@core/domain/models/user.model';
import { AuthService } from '@core/auth/auth.service';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

describe('ProfileComponent', () => {
  let component: ProfileComponent;
  let fixture: ComponentFixture<ProfileComponent>;
  let getCurrentUserSpy: jasmine.Spy;
  let changePasswordSpy: jasmine.Spy;
  let successSpy: jasmine.Spy;
  let errorSpy: jasmine.Spy;
  let translateSpy: jasmine.Spy;

  const user: User = {
    id: 'u1',
    userName: 'david',
    email: 'david@example.com',
    name: 'David',
    phoneNumber: '999',
    companyOid: 'c1',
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
      updatedDate: '2026-01-01'
    },
    company: {
      id: 'c1',
      name: 'VichoBox',
      isActive: true,
      isDeleted: false
    }
  };

  beforeEach(() => {
    getCurrentUserSpy = jasmine
      .createSpy('getCurrentUser')
      .and.returnValue(of({ status: 200, message: 'OK', data: user }));
    changePasswordSpy = jasmine
      .createSpy('changePassword')
      .and.returnValue(of({ status: 200, message: 'OK', data: [] }));
    successSpy = jasmine.createSpy('success');
    errorSpy = jasmine.createSpy('error');
    translateSpy = jasmine.createSpy('translate').and.callFake((key: string) => key);

    TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        { provide: UsersService, useValue: { getCurrentUser: getCurrentUserSpy, changePassword: changePasswordSpy } },
        { provide: NotificationService, useValue: { success: successSpy, error: errorSpy } },
        { provide: I18nService, useValue: { translate: translateSpy } },
        {
          provide: AuthService,
          useValue: {
            isFirstLogin: () => false,
            completeFirstLogin: () => undefined
          }
        },
        provideAnimationsAsync()
      ]
    });

    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load the authenticated profile on init', () => {
    expect(getCurrentUserSpy).toHaveBeenCalled();
    expect(component.user()).toBe(user);
    expect(component.isLoading()).toBeFalse();
  });

  it('should resolve role and company names', () => {
    expect(component.getRoleName(user)).toBe('Admin');
    expect(component.getCompanyName(user)).toBe('VichoBox');
  });

  it('should fall back when the profile has no role or company', () => {
    const userWithoutReferences: User = { ...user, role: null, company: null };

    expect(component.getRoleName(userWithoutReferences)).toBe('PROFILE.NO_ROLE');
    expect(component.getCompanyName(userWithoutReferences)).toBe('PROFILE.NO_COMPANY');
  });

  it('should not submit an incomplete password form', () => {
    component.onSubmit();

    expect(changePasswordSpy).not.toHaveBeenCalled();
    expect(component.passwordForm.controls.currentPassword.touched).toBeTrue();
  });

  it('should not submit when the confirmation does not match', () => {
    component.passwordForm.setValue({
      currentPassword: 'secret123',
      newPassword: 'NewSecret#1',
      confirmPassword: 'OtherSecret#1'
    });

    component.onSubmit();

    expect(component.passwordForm.hasError('passwordsMismatch')).toBeTrue();
    expect(changePasswordSpy).not.toHaveBeenCalled();
  });

  it('should send the password change and notify success', () => {
    component.passwordForm.setValue({
      currentPassword: 'secret123',
      newPassword: 'NewSecret#1',
      confirmPassword: 'NewSecret#1'
    });

    component.onSubmit();

    expect(changePasswordSpy).toHaveBeenCalledWith({
      currentPassword: 'secret123',
      newPassword: 'NewSecret#1'
    });
    expect(successSpy).toHaveBeenCalledWith('PROFILE.PASSWORD.SUCCESS');
    expect(component.passwordForm.controls.currentPassword.value).toBe('');
    expect(component.isSaving()).toBeFalse();
  });

  it('should notify the error when the password change fails', () => {
    changePasswordSpy.and.returnValue(throwError(() => new Error('failure')));
    component.passwordForm.setValue({
      currentPassword: 'secret123',
      newPassword: 'NewSecret#1',
      confirmPassword: 'NewSecret#1'
    });

    component.onSubmit();

    expect(errorSpy).toHaveBeenCalledWith('PROFILE.PASSWORD.ERROR');
    expect(component.isSaving()).toBeFalse();
  });

  it('should format dates and fall back when the value is empty', () => {
    expect(component.formatDate('')).toBe('PROFILE.NO_DATA');
    expect(component.formatDate('2026-01-01')).not.toBe('');
  });
});
