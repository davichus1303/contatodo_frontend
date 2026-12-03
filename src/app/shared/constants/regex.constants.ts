/**
 * Password pattern kept in parity with the backend password rule: at least
 * one uppercase letter, one symbol and eight characters.
 */
export const PASSWORD_PATTERN =
  /^(?=.*[A-Z])(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,}$/;
