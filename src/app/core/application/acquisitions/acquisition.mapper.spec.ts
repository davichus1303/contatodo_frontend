import { mapAcquisitionPage, mapAcquisitions } from './acquisition.mapper';

describe('mapAcquisitions', () => {
  const validAcquisition = {
    id: 'a1',
    productName: 'Arroz',
    acquisitionType: 'Mercancia',
    quantity: 5,
    realCost: 50,
    unitRealCost: 10,
    unitPublicCost: 15,
    supplierName: 'ACME',
    invoiceNumber: 'F001',
    acquisitionDate: '2026-08-21T10:00:00',
    observations: 'ok'
  };

  it('should map a valid collection to domain acquisitions', () => {
    const result = mapAcquisitions([validAcquisition, { ...validAcquisition, id: 'a2', unitPublicCost: null }]);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.length).toBe(2);
      expect(result.value[0].productName).toBe('Arroz');
      expect(result.value[1].unitPublicCost).toBeUndefined();
    }
  });

  it('should fail with the offending index when an element is invalid', () => {
    const result = mapAcquisitions([validAcquisition, { ...validAcquisition, id: '' }]);

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((error) => error.field)).toContain('acquisitions[1].id');
    }
  });

  it('should reject a payload that is not an array', () => {
    expect(mapAcquisitions(null).ok).toBeFalse();
    expect(mapAcquisitions(validAcquisition).ok).toBeFalse();
  });
});

describe('mapAcquisitionPage', () => {
  const validAcquisition = {
    id: 'a1',
    productName: 'Arroz',
    acquisitionType: 'Mercancia',
    quantity: 5,
    realCost: 50,
    unitRealCost: 10,
    acquisitionDate: '2026-08-21T10:00:00'
  };

  it('should map a valid cursor page to domain acquisitions and navigation metadata', () => {
    const result = mapAcquisitionPage({
      content: [validAcquisition],
      size: 10,
      hasNext: true,
      hasPrevious: false,
      nextCursor: 'cursor-next',
      previousCursor: null
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.content.length).toBe(1);
      expect(result.value.content[0].id).toBe('a1');
      expect(result.value.size).toBe(10);
      expect(result.value.hasNext).toBeTrue();
      expect(result.value.hasPrevious).toBeFalse();
      expect(result.value.nextCursor).toBe('cursor-next');
      expect(result.value.previousCursor).toBeNull();
    }
  });

  it('should reject a page with invalid navigation metadata', () => {
    const result = mapAcquisitionPage({
      content: [validAcquisition],
      size: 'ten',
      hasNext: 'yes',
      hasPrevious: false,
      nextCursor: 42,
      previousCursor: null
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      const fields = result.error.map((error) => error.field);
      expect(fields).toContain('size');
      expect(fields).toContain('hasNext');
      expect(fields).toContain('nextCursor');
    }
  });

  it('should reject a payload that is not an object', () => {
    expect(mapAcquisitionPage(null).ok).toBeFalse();
    expect(mapAcquisitionPage([validAcquisition]).ok).toBeFalse();
  });
});
