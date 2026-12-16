import { mapSalePage, mapSales } from './sale.mapper';

describe('mapSales', () => {
  const validSale = {
    id: 's1',
    saleNumber: 1,
    products: [
      {
        productOid: 'p1',
        productName: 'Arroz',
        quantity: 2,
        unitOfMeasureOid: 'uom-1',
        unitOfMeasureName: 'Unidad',
        unitOfMeasureAbbrev: 'u',
        partialPrice: 30
      }
    ],
    byUserOid: 'u1',
    totalCost: 16,
    originalTotalPrice: 30,
    totalSalePrice: 30,
    saleDate: '2026-08-21T12:00:00',
    notes: '',
    createdDate: '2026-08-21T12:00:00',
    updatedDate: '2026-08-21T12:00:00'
  };

  it('should map a valid collection to domain sales', () => {
    const result = mapSales([
      validSale,
      {
        ...validSale,
        id: 's2',
        products: [{ ...validSale.products[0], productName: undefined }]
      }
    ]);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.length).toBe(2);
      expect(result.value[0].products[0].productName).toBe('Arroz');
      expect(result.value[1].products[0].productName).toBeUndefined();
    }
  });

  it('should accept the legacy userOid field as a fallback for byUserOid', () => {
    const legacy = { ...validSale, byUserOid: undefined, userOid: 'legacy-user' };
    const result = mapSales([legacy]);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value[0].userOid).toBe('legacy-user');
    }
  });

  it('should preserve the payment methods returned in the payload', () => {
    const result = mapSales([
      {
        ...validSale,
        paymentMethods: [
          { oid: ' pm-cash ', name: ' Efectivo ', amount: 30 },
          { oid: 'pm-card', name: 'Tarjeta', amount: 0 }
        ]
      }
    ]);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value[0].paymentMethods).toEqual([
        { oid: 'pm-cash', name: 'Efectivo', amount: 30 },
        { oid: 'pm-card', name: 'Tarjeta', amount: 0 }
      ]);
    }
  });

  it('should omit payment methods when the payload does not include them', () => {
    const result = mapSales([validSale]);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value[0].paymentMethods).toBeUndefined();
    }
  });

  it('should fail with a paymentMethods violation when an amount is invalid', () => {
    const result = mapSales([
      {
        ...validSale,
        paymentMethods: [
          { oid: 'pm-cash', name: 'Efectivo', amount: 30 },
          { oid: 'pm-card', name: 'Tarjeta', amount: -1 }
        ]
      }
    ]);

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((error) => error.field)).toContain('sales[0].paymentMethods');
    }
  });

  it('should fail with the offending index when an element is invalid', () => {
    const result = mapSales([validSale, { ...validSale, id: '' }]);

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((error) => error.field)).toContain('sales[1].id');
    }
  });

  it('should reject a payload that is not an array', () => {
    expect(mapSales(null).ok).toBeFalse();
    expect(mapSales(validSale).ok).toBeFalse();
  });
});

describe('mapSalePage', () => {
  const validSale = {
    id: 's1',
    saleNumber: 1,
    products: [
      {
        productOid: 'p1',
        productName: 'Arroz',
        quantity: 2,
        partialPrice: 30
      }
    ],
    byUserOid: 'u1',
    totalCost: 16,
    originalTotalPrice: 30,
    totalSalePrice: 30,
    saleDate: '2026-08-21T12:00:00',
    notes: '',
    createdDate: '2026-08-21T12:00:00',
    updatedDate: '2026-08-21T12:00:00'
  };

  it('should map a valid cursor page to domain sales and navigation metadata', () => {
    const result = mapSalePage({
      content: [validSale],
      size: 10,
      hasNext: true,
      hasPrevious: true,
      nextCursor: 'cursor-next',
      previousCursor: 'cursor-previous'
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.content.length).toBe(1);
      expect(result.value.content[0].id).toBe('s1');
      expect(result.value.size).toBe(10);
      expect(result.value.hasNext).toBeTrue();
      expect(result.value.hasPrevious).toBeTrue();
      expect(result.value.nextCursor).toBe('cursor-next');
      expect(result.value.previousCursor).toBe('cursor-previous');
    }
  });

  it('should accumulate content and metadata violations', () => {
    const result = mapSalePage({
      content: [{ ...validSale, id: '' }],
      size: Number.NaN,
      hasNext: 'yes',
      hasPrevious: false,
      nextCursor: 7,
      previousCursor: null
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      const fields = result.error.map((error) => error.field);
      expect(fields).toContain('sales[0].id');
      expect(fields).toContain('size');
      expect(fields).toContain('hasNext');
      expect(fields).toContain('nextCursor');
    }
  });

  it('should reject a payload that is not an object', () => {
    expect(mapSalePage(null).ok).toBeFalse();
  });
});