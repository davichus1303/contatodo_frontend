import { mapPaymentMethods } from './payment-method.mapper';

describe('mapPaymentMethods', () => {
  const validPaymentMethod = {
    id: 'pm1',
    name: 'Cash',
    description: 'Cash payment',
    companyOid: 'company-1',
    isDelete: false,
    isActive: true,
    isDefault: false
  };

  it('should map a valid collection to domain payment methods', () => {
    const result = mapPaymentMethods([validPaymentMethod, { id: 'pm2', name: 'Card', isDefault: true }]);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.length).toBe(2);
      expect(result.value[0].name).toBe('Cash');
      expect(result.value[0].isActive).toBeTrue();
      expect(result.value[0].isDefault).toBeFalse();
      expect(result.value[1].isActive).toBeFalse();
      expect(result.value[1].isDefault).toBeTrue();
    }
  });

  it('should fail with the offending index when an element is invalid', () => {
    const result = mapPaymentMethods([validPaymentMethod, { id: '', name: 'Card' }]);

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((error) => error.field)).toContain('paymentMethods[1].id');
    }
  });

  it('should index an invalid isDefault field', () => {
    const result = mapPaymentMethods([validPaymentMethod, { id: 'pm2', name: 'Card', isDefault: 'yes' }]);

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((error) => error.field)).toContain('paymentMethods[1].isDefault');
    }
  });

  it('should accumulate every violation with its index', () => {
    const result = mapPaymentMethods([{ id: '', name: '' }, { id: 'pm2', name: 'Card' }]);

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      const fields = result.error.map((error) => error.field);
      expect(fields).toContain('paymentMethods[0].id');
      expect(fields).toContain('paymentMethods[0].name');
    }
  });

  it('should reject a payload that is not an array', () => {
    expect(mapPaymentMethods(null).ok).toBeFalse();
    expect(mapPaymentMethods({ id: 'pm1' }).ok).toBeFalse();
    expect(mapPaymentMethods('payment-method').ok).toBeFalse();
  });
});
