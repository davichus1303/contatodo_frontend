import { mapBranches } from './branch.mapper';

describe('mapBranches', () => {
  const validBranch = {
    id: 'b1',
    name: 'Sucursal Norte',
    ubication: 'Lima',
    phoneNumber: '987654321',
    companyOid: 'company-1',
    isDelete: false,
    isActive: true
  };

  it('should map a valid collection to domain branches', () => {
    const result = mapBranches([validBranch, { id: 'b2', name: 'Sucursal Sur' }]);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.length).toBe(2);
      expect(result.value[0].name).toBe('Sucursal Norte');
      expect(result.value[0].isActive).toBeTrue();
      expect(result.value[1].isActive).toBeFalse();
    }
  });

  it('should fail with the offending index when an element is invalid', () => {
    const result = mapBranches([validBranch, { id: '', name: 'Sucursal Sur' }]);

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((error) => error.field)).toContain('branches[1].id');
    }
  });

  it('should accumulate every violation with its index', () => {
    const result = mapBranches([{ id: '', name: '' }, { id: 'b2', name: 'Sucursal Sur' }]);

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      const fields = result.error.map((error) => error.field);
      expect(fields).toContain('branches[0].id');
      expect(fields).toContain('branches[0].name');
    }
  });

  it('should reject a payload that is not an array', () => {
    expect(mapBranches(null).ok).toBeFalse();
    expect(mapBranches({ id: 'b1' }).ok).toBeFalse();
    expect(mapBranches('branch').ok).toBeFalse();
  });
});
