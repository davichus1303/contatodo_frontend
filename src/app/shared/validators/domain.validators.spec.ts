import { FormControl } from '@angular/forms';
import { domainPassword } from './domain.validators';

describe('domainPassword', () => {
  const validator = domainPassword();

  it('should accept a password with uppercase, symbol and minimum length', () => {
    expect(validator(new FormControl('NewSecret#1'))).toBeNull();
  });

  it('should reject a password without uppercase', () => {
    expect(validator(new FormControl('newsecret#1'))).toEqual({ password: true });
  });

  it('should reject a password without symbol', () => {
    expect(validator(new FormControl('NewSecret1'))).toEqual({ password: true });
  });

  it('should reject a password shorter than eight characters', () => {
    expect(validator(new FormControl('Ab#1'))).toEqual({ password: true });
  });

  it('should accept empty values so requiredness stays a separate concern', () => {
    expect(validator(new FormControl<string | null>(''))).toBeNull();
    expect(validator(new FormControl<string | null>(null))).toBeNull();
  });
});
