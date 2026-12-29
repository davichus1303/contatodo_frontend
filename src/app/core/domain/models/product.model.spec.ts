import { createProduct, PRODUCT_BARCODE_MAX_LENGTH, PRODUCT_DESCRIPTION_MAX_LENGTH, PRODUCT_NAME_MAX_LENGTH } from './product.model';

const validProduct = {
  id: 'p1',
  name: 'Ceviche',
  description: 'Fish dish',
  unitOfMeasures: ['uom-lt', 'uom-kg'],
  stock: 10,
  code: 'P001',
  realCost: 8,
  unitRealCost: 8,
  unitPublicCost: 15,
  isActive: true,
  createdDate: '2026-01-01',
  updatedDate: '2026-01-01'
};

describe('createProduct', () => {
  it('should accept a fully populated payload and build the product', () => {
    const result = createProduct({ ...validProduct, urlPhoto: 'https://cdn.example.com/p1.png' });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.id).toBe('p1');
      expect(result.value.name).toBe('Ceviche');
      expect(result.value.stock).toBe(10);
      expect(result.value.unitOfMeasures).toEqual(['uom-lt', 'uom-kg']);
      expect(result.value.unitOfMeasureDetails).toBeUndefined();
      expect(result.value.urlPhoto).toBe('https://cdn.example.com/p1.png');
      expect(result.value.isActive).toBeTrue();
    }
  });

  it('should normalize and deduplicate unit identifiers', () => {
    const result = createProduct({
      ...validProduct,
      unitOfMeasures: [' uom-lt ', '', 'uom-lt', 'uom-kg']
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.unitOfMeasures).toEqual(['uom-lt', 'uom-kg']);
    }
  });

  it('should default unit identifiers to an empty list when absent', () => {
    const { unitOfMeasures, ...withoutUnits } = validProduct;

    const result = createProduct(withoutUnits);

    expect(unitOfMeasures).toEqual(['uom-lt', 'uom-kg']);
    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.unitOfMeasures).toEqual([]);
    }
  });

  it('should reject unit identifiers that are not strings', () => {
    const result = createProduct({ ...validProduct, unitOfMeasures: ['uom-lt', 3] });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('unitOfMeasures');
    }
  });

  it('should map the resolved unit details when present', () => {
    const result = createProduct({
      ...validProduct,
      unitOfMeasureDetails: [{ oid: ' uom-lt ', name: ' Litro ' }]
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.unitOfMeasureDetails).toEqual([{ oid: 'uom-lt', name: 'Litro' }]);
    }
  });

  it('should map the pack flag of resolved unit details when present', () => {
    const result = createProduct({
      ...validProduct,
      unitOfMeasureDetails: [
        { oid: 'uom-lt', name: 'Litro', isPack: false },
        { oid: 'uom-doc', name: 'Docena', isPack: true }
      ]
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.unitOfMeasureDetails).toEqual([
        { oid: 'uom-lt', name: 'Litro', isPack: false },
        { oid: 'uom-doc', name: 'Docena', isPack: true }
      ]);
    }
  });

  it('should reject a non-boolean pack flag in unit details', () => {
    const result = createProduct({
      ...validProduct,
      unitOfMeasureDetails: [{ oid: 'uom-lt', name: 'Litro', isPack: 'yes' }]
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('unitOfMeasureDetails');
    }
  });

  it('should map a positive pack size', () => {
    const result = createProduct({ ...validProduct, packSize: 12 });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.packSize).toBe(12);
    }
  });

  it('should leave the pack size undefined when absent', () => {
    const result = createProduct(validProduct);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.packSize).toBeUndefined();
    }
  });

  it('should reject pack sizes that are not positive integers', () => {
    for (const packSize of [0, -1, 1.5, '12']) {
      const result = createProduct({ ...validProduct, packSize });

      expect(result.ok).toBeFalse();
      if (!result.ok) {
        expect(result.error.map((currentError) => currentError.field)).toContain('packSize');
      }
    }
  });

  it('should map a trimmed barcode when present', () => {
    const result = createProduct({ ...validProduct, barcode: '  7501234567890  ' });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.barcode).toBe('7501234567890');
    }
  });

  it('should leave the barcode undefined when absent or blank', () => {
    for (const barcode of [undefined, null, '', '   ']) {
      const result = createProduct({ ...validProduct, barcode });

      expect(result.ok).toBeTrue();
      if (result.ok) {
        expect(result.value.barcode).toBeUndefined();
      }
    }
  });

  it('should reject a barcode that is not a string', () => {
    const result = createProduct({ ...validProduct, barcode: 7501234567890 });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('barcode');
    }
  });

  it('should map the branch stock assignments when present', () => {
    const result = createProduct({
      ...validProduct,
      branches: [
        { branchOid: ' b1 ', branchName: ' Bodega ', quantity: 450 },
        { branchOid: 'b2', branchName: 'Tienda', quantity: 50 }
      ]
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.branches).toEqual([
        { branchOid: 'b1', branchName: 'Bodega', quantity: 450 },
        { branchOid: 'b2', branchName: 'Tienda', quantity: 50 }
      ]);
    }
  });

  it('should leave the branch assignments undefined when absent', () => {
    const result = createProduct(validProduct);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.branches).toBeUndefined();
    }
  });

  it('should reject branch assignments with an invalid quantity', () => {
    const result = createProduct({
      ...validProduct,
      branches: [{ branchOid: 'b1', branchName: 'Bodega', quantity: -1 }]
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('branches');
    }
  });

  it('should reject branch assignments without a branch identifier', () => {
    const result = createProduct({
      ...validProduct,
      branches: [{ branchName: 'Bodega', quantity: 10 }]
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('branches');
    }
  });

  it('should reject malformed unit details', () => {
    const result = createProduct({
      ...validProduct,
      unitOfMeasureDetails: [{ oid: 'uom-lt' }]
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('unitOfMeasureDetails');
    }
  });

  it('should reject non-object payloads', () => {
    const result = createProduct('not-an-object');

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error[0].field).toBe('product');
    }
  });

  it('should reject missing or blank id', () => {
    const withoutId = { ...validProduct, id: '' };
    const withBlankId = { ...validProduct, id: '   ' };

    [withoutId, withBlankId].forEach((currentPayload) => {
      const result = createProduct(currentPayload);
      expect(result.ok).toBeFalse();
      if (!result.ok) {
        expect(result.error.some((currentError) => currentError.field === 'id')).toBeTrue();
      }
    });
  });

  it('should reject missing or blank name', () => {
    const result = createProduct({ ...validProduct, name: undefined });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('name');
    }
  });

  const numericFields = ['stock', 'realCost', 'unitRealCost', 'unitPublicCost'] as const;

  it('should reject non-numeric monetary and stock fields', () => {
    for (const field of numericFields) {
      const result = createProduct({ ...validProduct, [field]: '12abc' });

      expect(result.ok).toBeFalse();
      if (!result.ok) {
        expect(result.error.map((currentError) => currentError.field)).toContain(field);
      }
    }
  });

  it('should reject payloads missing required numeric fields', () => {
    const { stock, ...withoutStock } = validProduct;

    const result = createProduct(withoutStock);

    expect(stock).toBe(10);
    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('stock');
    }
  });

  it('should normalize optional text and status fields', () => {
    const result = createProduct({
      ...validProduct,
      id: '  p1  ',
      name: '  Ceviche  ',
      code: '  ',
      description: null,
      urlPhoto: '   ',
      isActive: undefined,
      createdDate: undefined,
      updatedDate: undefined
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.id).toBe('p1');
      expect(result.value.name).toBe('Ceviche');
      expect(result.value.code).toBe('');
      expect(result.value.description).toBe('');
      expect(result.value.urlPhoto).toBeUndefined();
      expect(result.value.isActive).toBeFalse();
    }
  });

  it('should expose backend length constraints for forms', () => {
    expect(PRODUCT_NAME_MAX_LENGTH).toBe(100);
    expect(PRODUCT_DESCRIPTION_MAX_LENGTH).toBe(500);
    expect(PRODUCT_BARCODE_MAX_LENGTH).toBe(64);
  });
});
