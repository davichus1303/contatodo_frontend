import { createBranch } from './branch.model';

const validBranch = {
  id: 'b1',
  name: ' Sucursal Norte ',
  ubication: 'Lima',
  phoneNumber: '987654321',
  companyOid: 'company-1',
  createdDate: '2026-01-01',
  updatedDate: '2026-01-01',
  byUserOid: 'user-1',
  isDelete: false,
  isActive: true
};

describe('createBranch', () => {
  it('should accept a valid payload and preserve every field', () => {
    const result = createBranch(validBranch);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.id).toBe('b1');
      expect(result.value.name).toBe('Sucursal Norte');
      expect(result.value.ubication).toBe('Lima');
      expect(result.value.phoneNumber).toBe('987654321');
      expect(result.value.companyOid).toBe('company-1');
      expect(result.value.isActive).toBeTrue();
      expect(result.value.isDelete).toBeFalse();
    }
  });

  it('should default the status flags to false when absent', () => {
    const { isActive, isDelete, ...withoutFlags } = validBranch;

    const result = createBranch(withoutFlags);

    expect(isActive).toBeTrue();
    expect(isDelete).toBeFalse();
    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.isActive).toBeFalse();
      expect(result.value.isDelete).toBeFalse();
    }
  });

  it('should reject a non-boolean status flag', () => {
    const result = createBranch({ ...validBranch, isActive: 'yes' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('isActive');
    }
  });

  it('should reject a non-string optional field', () => {
    const result = createBranch({ ...validBranch, phoneNumber: 123 });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('phoneNumber');
    }
  });

  it('should accumulate the missing identity fields', () => {
    const result = createBranch({});

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      const fields = result.error.map((currentError) => currentError.field);
      expect(fields).toContain('id');
      expect(fields).toContain('name');
    }
  });

  it('should normalize blank optional text to undefined', () => {
    const result = createBranch({ ...validBranch, ubication: '   ', phoneNumber: null });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.ubication).toBeUndefined();
      expect(result.value.phoneNumber).toBeUndefined();
    }
  });
});
