/**
 * Transport payload for changing the password of the authenticated user.
 */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
