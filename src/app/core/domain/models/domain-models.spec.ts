import { createAcquisitionType } from './acquisition-type.model';
import { createAcquisition } from './acquisition.model';
import { createModule } from './module.model';
import { createSale, createSaleHistorySummary } from './sale.model';
import { createUser } from './user.model';

describe('createSale', () => {
  const validProduct = {
    productOid: 'p1',
    productName: 'Arroz',
    quantity: 2,
    unitOfMeasureOid: 'uom-1',
    unitOfMeasureName: 'Unidad',
    unitOfMeasureAbbrev: 'u',
    partialPrice: 30
  };

  const validSale = {
    id: 's1',
    saleNumber: 1,
    products: [validProduct],
    byUserOid: 'u1',
    totalCost: 16,
    originalTotalPrice: 30,
    totalSalePrice: 30,
    saleDate: '2026-08-21T12:00:00',
    notes: '',
    createdDate: '2026-08-21T12:00:00',
    updatedDate: '2026-08-21T12:00:00'
  };

  it('should accept a valid sale and preserve every field', () => {
    const result = createSale(validSale);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.totalSalePrice).toBe(30);
      expect(result.value.products.length).toBe(1);
      expect(result.value.products[0].productOid).toBe('p1');
      expect(result.value.products[0].quantity).toBe(2);
      expect(result.value.products[0].partialPrice).toBe(30);
    }
  });

  it('should reject a payload without id', () => {
    const result = createSale({ ...validSale, id: null });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('id');
    }
  });

  it('should reject non-numeric sale fields when present', () => {
    const numericFields = ['saleNumber', 'totalCost', 'originalTotalPrice', 'totalSalePrice'] as const;
    for (const field of numericFields) {
      const result = createSale({ ...validSale, [field]: NaN });

      expect(result.ok).toBeFalse();
      if (!result.ok) {
        expect(result.error.map((currentError) => currentError.field)).toContain(field);
      }
    }
  });

  it('should require the identity, product and date fields', () => {
    const result = createSale({ id: 's1', saleNumber: 1 });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      const fields = result.error.map((currentError) => currentError.field);
      expect(fields).toContain('products');
      expect(fields).toContain('userOid');
      expect(fields).toContain('saleDate');
      expect(fields).toContain('createdDate');
    }
  });

  it('should reject an empty products collection', () => {
    const result = createSale({ ...validSale, products: [] });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('products');
    }
  });

  it('should require every product line to carry a partial price', () => {
    const result = createSale({
      ...validSale,
      products: [{ productOid: 'p1', quantity: 2 }]
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('partialPrice');
    }
  });

  it('should normalize optional productName and default blank notes to empty string', () => {
    const result = createSale({
      ...validSale,
      id: ' s1 ',
      products: [{ ...validProduct, productName: '  Arroz  ' }],
      notes: null
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.id).toBe('s1');
      expect(result.value.products[0].productName).toBe('Arroz');
      expect(result.value.notes).toBe('');
    }
  });

  it('should trim and keep branchOid when present and omit it for legacy sales or blank values', () => {
    const withBranch = createSale({ ...validSale, branchOid: '  branch-1  ' });
    expect(withBranch.ok).toBeTrue();
    if (withBranch.ok) {
      expect(withBranch.value.branchOid).toBe('branch-1');
    }

    for (const branchOid of [undefined, null, '', '   ']) {
      const legacy = createSale({ ...validSale, branchOid });
      expect(legacy.ok).toBeTrue();
      if (legacy.ok) {
        expect(legacy.value.branchOid).toBeUndefined();
      }
    }
  });

  it('should keep the unit of measure fields when the product line declares them', () => {
    const result = createSale(validSale);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.products[0].unitOfMeasureOid).toBe('uom-1');
      expect(result.value.products[0].unitOfMeasureName).toBe('Unidad');
      expect(result.value.products[0].unitOfMeasureAbbrev).toBe('u');
    }
  });

  it('should leave the unit of measure fields undefined for legacy sales', () => {
    const result = createSale({
      ...validSale,
      products: [{ productOid: 'p1', quantity: 2, partialPrice: 30 }]
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.products[0].unitOfMeasureOid).toBeUndefined();
      expect(result.value.products[0].unitOfMeasureAbbrev).toBeUndefined();
    }
  });

  it('should keep the valid promotions of a product line', () => {
    const result = createSale({
      ...validSale,
      products: [{
        ...validProduct,
        promotions: [{
          id: 'deal-1',
          productOid: 'p1',
          unitOfMeasureOid: 'uom-1',
          quantity: 2,
          price: 25,
          companyOid: 'company-1',
          isActive: true,
          isDelete: false
        }]
      }]
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.products[0].promotions.length).toBe(1);
      expect(result.value.products[0].promotions[0].quantity).toBe(2);
      expect(result.value.products[0].promotions[0].price).toBe(25);
    }
  });

  it('should drop invalid promotions without failing the sale', () => {
    const result = createSale({
      ...validSale,
      products: [{
        ...validProduct,
        promotions: [
          { id: 'deal-1' },
          {
            id: 'deal-2',
            productOid: 'p1',
            unitOfMeasureOid: 'uom-1',
            quantity: 3,
            price: 10,
            companyOid: 'company-1',
            isActive: true,
            isDelete: false
          }
        ]
      }]
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.products[0].promotions.length).toBe(1);
      expect(result.value.products[0].promotions[0].id).toBe('deal-2');
    }
  });

  it('should default promotions to an empty list when absent', () => {
    const result = createSale(validSale);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.products[0].promotions).toEqual([]);
    }
  });
});

describe('createSaleHistorySummary', () => {
  const validSummary = {
    totalSales: 2,
    totalRevenue: 30,
    totalCost: 14,
    grossProfit: 16,
    totalExpenses: 5,
    netProfit: 11
  };

  it('should accept a valid summary and preserve every field', () => {
    const result = createSaleHistorySummary(validSummary);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.totalSales).toBe(2);
      expect(result.value.grossProfit).toBe(16);
      expect(result.value.totalExpenses).toBe(5);
      expect(result.value.netProfit).toBe(11);
    }
  });

  it('should reject non-numeric metrics', () => {
    const result = createSaleHistorySummary({ ...validSummary, netProfit: 'nope' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('netProfit');
    }
  });

  it('should reject a payload that is not an object', () => {
    expect(createSaleHistorySummary(null).ok).toBeFalse();
    expect(createSaleHistorySummary([]).ok).toBeFalse();
  });
});

describe('createAcquisition', () => {
  const validAcquisition = {
    id: 'a1',
    productName: 'Arroz',
    acquisitionType: 'type-1',
    quantity: 5,
    realCost: 50,
    unitRealCost: 10,
    unitPublicCost: 15,
    supplierName: 'ACME',
    invoiceNumber: 'F001',
    acquisitionDate: '2026-08-21T10:00:00',
    observations: ''
  };

  it('should accept a valid acquisition', () => {
    const result = createAcquisition(validAcquisition);

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.productName).toBe('Arroz');
    }
  });

  it('should reject garbage numeric values', () => {
    const result = createAcquisition({ ...validAcquisition, quantity: 'five' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('quantity');
    }
  });

  it('should require monetary fields and identity text', () => {
    const result = createAcquisition({ id: 'a1', productName: 'Arroz', acquisitionType: 'x' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      const fields = result.error.map((currentError) => currentError.field);
      expect(fields).toContain('acquisitionDate');
      expect(fields).toContain('realCost');
      expect(fields).toContain('unitRealCost');
    }
  });

  it('should normalize nullable optional fields to undefined', () => {
    const result = createAcquisition({
      id: ' a1 ',
      productName: ' Arroz ',
      acquisitionType: ' Mercancia ',
      quantity: null,
      realCost: 50,
      unitRealCost: 0,
      unitPublicCost: null,
      supplierName: '   ',
      invoiceNumber: null,
      acquisitionDate: '2026-08-21T10:00:00',
      observations: null
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.id).toBe('a1');
      expect(result.value.acquisitionType).toBe('Mercancia');
      expect(result.value.quantity).toBeUndefined();
      expect(result.value.unitPublicCost).toBeUndefined();
      expect(result.value.supplierName).toBeUndefined();
      expect(result.value.invoiceNumber).toBeUndefined();
      expect(result.value.observations).toBeUndefined();
    }
  });
});

describe('createAcquisitionType', () => {
  it('should reject missing name', () => {
    const result = createAcquisitionType({ id: 't1' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('name');
    }
  });

  it('should reject non-boolean isActive when present', () => {
    const result = createAcquisitionType({ id: 't1', name: 'Compra', isActive: 'yes' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('isActive');
    }
  });

  it('should accept a minimal type without optional flags', () => {
    const result = createAcquisitionType({ id: 't1', name: 'Compra' });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.affectsInventory).toBeUndefined();
      expect(result.value.isActive).toBeFalse();
      expect(result.value.isDeleted).toBeFalse();
    }
  });

  it('should normalize text fields and preserve affectsInventory', () => {
    const result = createAcquisitionType({
      id: '  t1  ',
      name: '  Mercancia  ',
      description: '   ',
      isActive: true,
      isDeleted: false,
      affectsInventory: false
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.id).toBe('t1');
      expect(result.value.name).toBe('Mercancia');
      expect(result.value.description).toBeUndefined();
      expect(result.value.isActive).toBeTrue();
      expect(result.value.affectsInventory).toBeFalse();
    }
  });
});

describe('createModule', () => {
  it('should require id, name and link', () => {
    const result = createModule({ id: 'm1', name: 'Sales' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('link');
    }
  });

  it('should accept a navigable module', () => {
    const result = createModule({ id: 'm1', name: 'Sales', link: '/sales' });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.link).toBe('/sales');
      expect(result.value.category).toBeUndefined();
    }
  });
});

describe('createUser', () => {
  it('should reject invalid email', () => {
    const result = createUser({ id: 'u1', email: 'not-an-email' });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('email');
    }
  });

  it('should accept a session user with valid email', () => {
    const result = createUser({
      id: 'u1',
      userName: 'david',
      email: 'david@example.com',
      name: 'David',
      createdDate: '2026-01-01',
      updatedDate: '2026-01-01',
      active: true
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.userName).toBe('david');
    }
  });

  it('should normalize the optional phone number and status flag', () => {
    const result = createUser({
      id: 'u1',
      userName: 'david',
      email: 'david@example.com',
      name: 'David',
      phoneNumber: null,
      active: undefined
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.phoneNumber).toBeUndefined();
      expect(result.value.active).toBeFalse();
      expect(result.value.role).toBeUndefined();
      expect(result.value.company).toBeUndefined();
    }
  });

  it('should validate an embedded role', () => {
    const result = createUser({
      id: 'u1',
      userName: 'david',
      email: 'david@example.com',
      name: 'David',
      active: true,
      role: { id: '', name: '', permissions: [] }
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('role.id');
    }
  });

  it('should map an embedded company', () => {
    const result = createUser({
      id: 'u1',
      userName: 'david',
      email: 'david@example.com',
      name: 'David',
      active: true,
      company: { id: 'c1', name: 'VichoBox', isActive: true, isDeleted: false }
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.company?.name).toBe('VichoBox');
    }
  });

  it('should reject an invalid embedded company', () => {
    const result = createUser({
      id: 'u1',
      userName: 'david',
      email: 'david@example.com',
      name: 'David',
      active: true,
      company: { id: '', name: '' }
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('company.id');
    }
  });

  it('should map the embedded branch reference and branchOid', () => {
    const result = createUser({
      id: 'u1',
      userName: 'david',
      email: 'david@example.com',
      name: 'David',
      active: true,
      branchOid: 'b1',
      branch: { oid: 'b1', name: '  Matriz  ' }
    });

    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.value.branchOid).toBe('b1');
      expect(result.value.branch?.oid).toBe('b1');
      expect(result.value.branch?.name).toBe('Matriz');
    }
  });

  it('should reject an invalid embedded branch', () => {
    const result = createUser({
      id: 'u1',
      userName: 'david',
      email: 'david@example.com',
      name: 'David',
      active: true,
      branch: { oid: 'b1' }
    });

    expect(result.ok).toBeFalse();
    if (!result.ok) {
      expect(result.error.map((currentError) => currentError.field)).toContain('branch');
    }
  });
});
