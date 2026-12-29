import { createProductTransfer, createProductTransferItem } from './product-transfer.model';

describe('product transfer model', () => {
  const rawItem = {
    productOid: ' p1 ',
    productName: ' Arroz ',
    quantity: 4,
    unitOfMeasureOid: 'uom-kg',
    unitName: 'Kilogramo',
    originBranchOid: 'b1',
    originBranchName: ' Norte ',
    destinationBranchOid: 'b2',
    destinationBranchName: ' Centro '
  };

  const rawTransfer = {
    id: ' t1 ',
    products: [rawItem],
    byUserOid: 'u1',
    companyOid: 'c1',
    createdDate: '2026-12-17T10:00:00',
    isDeleted: false
  };

  it('should normalize a valid transfer item', () => {
    const result = createProductTransferItem(rawItem);

    expect(result.ok).toBeTrue();
    if (!result.ok) {
      return;
    }
    expect(result.value.productOid).toBe('p1');
    expect(result.value.productName).toBe('Arroz');
    expect(result.value.originBranchName).toBe('Norte');
    expect(result.value.destinationBranchName).toBe('Centro');
    expect(result.value.quantity).toBe(4);
  });

  it('should accumulate every item violation before failing', () => {
    const result = createProductTransferItem({ ...rawItem, productOid: '', quantity: 0 });

    expect(result.ok).toBeFalse();
    if (result.ok) {
      return;
    }
    expect(result.error.map((error) => error.field)).toEqual(['productOid', 'quantity']);
  });

  it('should reject a non-integer quantity', () => {
    const result = createProductTransferItem({ ...rawItem, quantity: 1.5 });

    expect(result.ok).toBeFalse();
  });

  it('should normalize a valid transfer with its audit fields', () => {
    const result = createProductTransfer(rawTransfer);

    expect(result.ok).toBeTrue();
    if (!result.ok) {
      return;
    }
    expect(result.value.id).toBe('t1');
    expect(result.value.products.length).toBe(1);
    expect(result.value.products[0].productOid).toBe('p1');
    expect(result.value.companyOid).toBe('c1');
    expect(result.value.createdDate).toBe('2026-12-17T10:00:00');
    expect(result.value.isDeleted).toBeFalse();
  });

  it('should accumulate transfer and nested item violations with their index', () => {
    const result = createProductTransfer({
      id: '',
      products: [{ ...rawItem, productOid: '' }]
    });

    expect(result.ok).toBeFalse();
    if (result.ok) {
      return;
    }
    expect(result.error.map((error) => error.field)).toContain('id');
    expect(result.error.map((error) => error.field)).toContain('products[0].productOid');
  });

  it('should reject a transfer whose products are not an array', () => {
    const result = createProductTransfer({ id: 't1', products: null });

    expect(result.ok).toBeFalse();
  });
});
