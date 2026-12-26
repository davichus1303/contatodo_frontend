import { mapProductPage, mapProducts } from './product.mapper';

describe('mapProducts', () => {
  const validProduct = {
    id: 'p1',
    name: 'Ceviche',
    description: 'Fish dish',
    unitOfMeasures: ['uom-lt'],
    packSize: 12,
    stock: 10,
    code: 'P001',
    realCost: 8,
    unitRealCost: 8,
    unitPublicCost: 15,
    isActive: true,
    branches: [{ branchOid: 'b1', branchName: 'Bodega', quantity: 10 }],
    createdDate: '2026-01-01',
    updatedDate: '2026-01-01'
  };

  it('should map a valid collection to domain products', () => {
    const result = mapProducts([validProduct, { ...validProduct, id: 'p2', name: 'Anticucho' }]);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.length).toBe(2);
      expect(result.value[0].name).toBe('Ceviche');
      expect(result.value[0].unitOfMeasures).toEqual(['uom-lt']);
      expect(result.value[0].packSize).toBe(12);
      expect(result.value[0].branches).toEqual([
        { branchOid: 'b1', branchName: 'Bodega', quantity: 10 }
      ]);
      expect(result.value[1].urlPhoto).toBeUndefined();
    }
  });

  it('should fail with the offending index when an element is invalid', () => {
    const result = mapProducts([validProduct, { ...validProduct, id: '' }]);

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((error) => error.field)).toContain('products[1].id');
    }
  });

  it('should reject a payload that is not an array', () => {
    expect(mapProducts(null).ok).toBeFalse();
    expect(mapProducts(validProduct).ok).toBeFalse();
    expect(mapProducts('products').ok).toBeFalse();
  });
});

describe('mapProductPage', () => {
  const validProduct = {
    id: 'p1',
    name: 'Ceviche',
    description: 'Fish dish',
    unitOfMeasures: ['uom-lt'],
    packSize: 12,
    stock: 10,
    code: 'P001',
    realCost: 8,
    unitRealCost: 8,
    unitPublicCost: 15,
    isActive: true,
    branches: [{ branchOid: 'b1', branchName: 'Bodega', quantity: 10 }],
    createdDate: '2026-01-01',
    updatedDate: '2026-01-01'
  };

  it('should map a valid page to domain products and metadata', () => {
    const result = mapProductPage({
      content: [validProduct],
      page: 1,
      size: 10,
      totalElements: 11,
      totalPages: 2
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.content.length).toBe(1);
      expect(result.value.content[0].name).toBe('Ceviche');
      expect(result.value.page).toBe(1);
      expect(result.value.size).toBe(10);
      expect(result.value.totalElements).toBe(11);
      expect(result.value.totalPages).toBe(2);
    }
  });

  it('should accumulate content and metadata violations', () => {
    const result = mapProductPage({
      content: [{ ...validProduct, id: '' }],
      page: '0',
      size: 10,
      totalElements: Number.NaN,
      totalPages: 1
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      const fields = result.error.map((error) => error.field);
      expect(fields).toContain('products[0].id');
      expect(fields).toContain('page');
      expect(fields).toContain('totalElements');
    }
  });

  it('should reject a payload that is not an object', () => {
    expect(mapProductPage(null).ok).toBeFalse();
    expect(mapProductPage([validProduct]).ok).toBeFalse();
    expect(mapProductPage('page').ok).toBeFalse();
  });
});
