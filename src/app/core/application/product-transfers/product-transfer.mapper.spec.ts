import { mapProductTransferPage, mapProductTransfers } from './product-transfer.mapper';

describe('product transfer mappers', () => {
  const rawTransfer = {
    id: 't1',
    products: [
      {
        productOid: 'p1',
        productName: 'Arroz',
        quantity: 2,
        unitOfMeasureOid: 'uom-kg',
        unitName: 'Kilogramo',
        originBranchOid: 'b1',
        originBranchName: 'Norte',
        destinationBranchOid: 'b2',
        destinationBranchName: 'Centro'
      }
    ],
    isDeleted: false
  };

  it('should map a validated transfer collection', () => {
    const result = mapProductTransfers([rawTransfer]);

    expect(result.ok).toBeTrue();
    if (!result.ok) {
      return;
    }
    expect(result.value.length).toBe(1);
    expect(result.value[0].products[0].destinationBranchName).toBe('Centro');
  });

  it('should reject a collection payload that is not an array', () => {
    const result = mapProductTransfers({});

    expect(result.ok).toBeFalse();
  });

  it('should map a complete cursor page', () => {
    const result = mapProductTransferPage({
      content: [rawTransfer],
      size: 10,
      hasNext: true,
      hasPrevious: false,
      nextCursor: 'next-cursor',
      previousCursor: null
    });

    expect(result.ok).toBeTrue();
    if (!result.ok) {
      return;
    }
    expect(result.value.content.length).toBe(1);
    expect(result.value.hasNext).toBeTrue();
    expect(result.value.nextCursor).toBe('next-cursor');
    expect(result.value.previousCursor).toBeNull();
  });

  it('should accumulate page violations', () => {
    const result = mapProductTransferPage({
      content: 'invalid',
      size: 'ten',
      hasNext: 'yes',
      nextCursor: 123
    });

    expect(result.ok).toBeFalse();
    if (result.ok) {
      return;
    }
    expect(result.error.map((error) => error.field)).toEqual(
      jasmine.arrayContaining(['content', 'size', 'hasNext', 'hasPrevious', 'nextCursor'])
    );
  });
});
