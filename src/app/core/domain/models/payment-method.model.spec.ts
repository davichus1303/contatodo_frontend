import { createPaymentMethod } from './payment-method.model';

const validPaymentMethod = {
  id: 'pm1',
  name: ' Cash ',
  description: 'Cash payment',
  companyOid: 'company-1',
  createdDate: '2026-01-01',
  updatedDate: '2026-01-01',
  byUserOid: 'user-1',
  isDelete: false,
  isActive: true,
  isDefault: false
};

describe('createPaymentMethod', () => {
  it('should accept a valid payload and preserve every field', () => {
    const result = createPaymentMethod(validPaymentMethod);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.id).toBe('pm1');
      expect(result.value.name).toBe('Cash');
      expect(result.value.description).toBe('Cash payment');
      expect(result.value.companyOid).toBe('company-1');
      expect(result.value.isActive).toBeTrue();
      expect(result.value.isDelete).toBeFalse();
      expect(result.value.isDefault).toBeFalse();
    }
  });

  it('should default the status flags to false when absent', () => {
    const { isActive, isDelete, isDefault, ...withoutFlags } = validPaymentMethod;

    const result = createPaymentMethod(withoutFlags);

    expect(isActive).toBeTrue();
    expect(isDelete).toBeFalse();
    expect(isDefault).toBeFalse();
    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.isActive).toBeFalse();
      expect(result.value.isDelete).toBeFalse();
      expect(result.value.isDefault).toBeFalse();
    }
  });

  it('should preserve isDefault when true', () => {
    const result = createPaymentMethod({ ...validPaymentMethod, isDefault: true });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.isDefault).toBeTrue();
    }
  });

  it('should reject a non-boolean status flag', () => {
    const result = createPaymentMethod({ ...validPaymentMethod, isActive: 'yes' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('isActive');
    }
  });

  it('should reject a non-boolean isDefault flag', () => {
    const result = createPaymentMethod({ ...validPaymentMethod, isDefault: 'yes' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('isDefault');
    }
  });

  it('should reject a non-string optional field', () => {
    const result = createPaymentMethod({ ...validPaymentMethod, description: 123 });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('description');
    }
  });

  it('should accumulate the missing identity fields', () => {
    const result = createPaymentMethod({});

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      const fields = result.error.map((currentError) => currentError.field);
      expect(fields).toContain('id');
      expect(fields).toContain('name');
    }
  });

  it('should normalize blank optional text to undefined', () => {
    const result = createPaymentMethod({ ...validPaymentMethod, description: '   ', byUserOid: null });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.description).toBeUndefined();
      expect(result.value.byUserOid).toBeUndefined();
    }
  });
});
