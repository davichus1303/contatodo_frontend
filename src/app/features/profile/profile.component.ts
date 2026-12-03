import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { UsersService } from '@core/application/users/users.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { ChangePasswordRequest } from '@core/application/dto/change-password-request.dto';
import { User } from '@core/domain/models/user.model';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { I18nService } from '@core/i18n/i18n.service';
import { displayOrFallback } from '@shared/utils/display.utils';
import { domainPassword } from '@shared/validators/domain.validators';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { AuthService } from '@core/auth/auth.service';

/**
 * Reactive form model for the password change form.
 */
type PasswordFormModel = {
  currentPassword: FormControl<string>;
  newPassword: FormControl<string>;
  confirmPassword: FormControl<string>;
};

/**
 * Cross-field validator that requires the confirmation to match the new password.
 *
 * @param control Password form group.
 * @returns Validation errors, or null when both passwords match.
 */
function passwordsMatch(control: AbstractControl): ValidationErrors | null {
  const newPassword = control.get('newPassword')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;
  return newPassword === confirmPassword ? null : { passwordsMismatch: true };
}

/**
 * Profile page of the authenticated user.
 *
 * Shows the user information resolved by the backend from the session token
 * and lets the user change its own password by providing the current one.
 */
@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProfileComponent {
  private readonly usersService = inject(UsersService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly notifications = inject(NotificationService);
  private readonly authService = inject(AuthService);
  readonly i18nService = inject(I18nService);

  readonly user = signal<User | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly isSaving = signal<boolean>(false);
  readonly hideCurrentPassword = signal<boolean>(true);
  readonly hideNewPassword = signal<boolean>(true);
  readonly hideConfirmPassword = signal<boolean>(true);
  readonly isFirstLoginRequired = signal<boolean>(this.authService.isFirstLogin());

  readonly passwordForm: FormGroup<PasswordFormModel> = this.formBuilder.group(
    {
      currentPassword: this.formBuilder.control(GENERAL_CONSTANTS.EMPTY, {
        validators: [Validators.required]
      }),
      newPassword: this.formBuilder.control(GENERAL_CONSTANTS.EMPTY, {
        validators: [Validators.required, domainPassword()]
      }),
      confirmPassword: this.formBuilder.control(GENERAL_CONSTANTS.EMPTY, {
        validators: [Validators.required]
      })
    },
    { validators: passwordsMatch }
  );

  constructor() {
    this.loadProfile();
  }

  /**
   * Current profile exposed to the template.
   *
   * @returns The loaded user, or null when it is not available yet.
   */
  get profile(): User | null {
    return this.user();
  }

  /**
   * Resolves a text value for display, falling back when it is empty.
   *
   * @param value Value to display.
   * @returns The value or the localized placeholder.
   */
  display(value: string | null | undefined): string {
    return displayOrFallback(value, this.i18nService.translate('PROFILE.NO_DATA'));
  }

  /**
   * Resolves the role name of the profile.
   *
   * @param user Profile user.
   * @returns Role name or the localized placeholder.
   */
  getRoleName(user: User): string {
    return displayOrFallback(user.role?.name, this.i18nService.translate('PROFILE.NO_ROLE'));
  }

  /**
   * Resolves the company name of the profile.
   *
   * @param user Profile user.
   * @returns Company name or the localized placeholder.
   */
  getCompanyName(user: User): string {
    return displayOrFallback(user.company?.name, this.i18nService.translate('PROFILE.NO_COMPANY'));
  }

  /**
   * Formats an ISO date for display.
   *
   * @param value ISO date text.
   * @returns Formatted date or the localized placeholder when it is empty.
   */
  formatDate(value: string): string {
    if (!value) {
      return this.i18nService.translate('PROFILE.NO_DATA');
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat(GENERAL_CONSTANTS.CURRENCY.LOCALE).format(date);
  }

  /**
   * Toggles the visibility of the current password field.
   */
  toggleCurrentPasswordVisibility(): void {
    this.hideCurrentPassword.update((current) => !current);
  }

  /**
   * Toggles the visibility of the new password field.
   */
  toggleNewPasswordVisibility(): void {
    this.hideNewPassword.update((current) => !current);
  }

  /**
   * Toggles the visibility of the confirmation password field.
   */
  toggleConfirmPasswordVisibility(): void {
    this.hideConfirmPassword.update((current) => !current);
  }

  /**
   * Validates the form and sends the password change request.
   */
  onSubmit(): void {
    if (this.passwordForm.invalid || this.isSaving()) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);

    const request: ChangePasswordRequest = {
      currentPassword: this.passwordForm.controls.currentPassword.value,
      newPassword: this.passwordForm.controls.newPassword.value
    };

    this.usersService.changePassword(request).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.passwordForm.reset();
        this.authService.completeFirstLogin();
        this.isFirstLoginRequired.set(false);
        this.notifications.success(this.i18nService.translate('PROFILE.PASSWORD.SUCCESS'));
      },
      error: (error: unknown) => {
        this.isSaving.set(false);
        this.notifications.error(
          extractApiErrorMessage(error, this.i18nService.translate('PROFILE.PASSWORD.ERROR'))
        );
      }
    });
  }

  /**
   * Loads the authenticated user profile from the backend.
   */
  private loadProfile(): void {
    this.isLoading.set(true);

    this.usersService.getCurrentUser().subscribe({
      next: (response: ApiResponse<User>) => {
        this.user.set(response.data ?? null);
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        this.user.set(null);
        this.isLoading.set(false);
        this.notifications.error(
          extractApiErrorMessage(error, this.i18nService.translate('PROFILE.MESSAGES.ERROR_LOADING'))
        );
      }
    });
  }
}
