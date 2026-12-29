import { Product } from '@core/domain/models/product.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { resolveTransferUnit } from './product-transfer-units.utils';

describe('resolveTransferUnit', () => {
  const baseUnit: UnitOfMeasure = {
    id: 'uom-kg',
    name: 'Kilogramo',
    abrev: 'kg',
    isActive: true,
    isDeleted: false,
    isDivisible: true,
    isPack: false,
    isDefault: false
  };
  const packUnit: UnitOfMeasure = {
    ...baseUnit,
    id: 'uom-pack',
    name: 'Caja',
    abrev: 'cja',
    isPack: true
  };
  const product: Product = {
    id: 'p1',
    name: 'Arroz',
    description: '',
    unitOfMeasures: ['uom-pack', 'uom-kg'],
    unitOfMeasureDetails: [
      { oid: 'uom-pack', name: 'Caja', isPack: true },
      { oid: 'uom-kg', name: 'Kilogramo', isPack: false }
    ],
    stock: 10,
    code: 'A001',
    realCost: 10,
    unitRealCost: 10,
    unitPublicCost: 15,
    isActive: true
  };

  it('should prefer the base unit declared by the product', () => {
    expect(resolveTransferUnit(product, [baseUnit, packUnit])).toEqual({
      oid: 'uom-kg',
      name: 'Kilogramo'
    });
  });

  it('should ignore declared units missing from the active catalog', () => {
    expect(resolveTransferUnit({ ...product, unitOfMeasures: [], unitOfMeasureDetails: [] }, [packUnit, baseUnit])).toEqual({
      oid: 'uom-kg',
      name: 'Kilogramo'
    });
  });

  it('should fall back to a pack unit when it is the only active unit', () => {
    expect(resolveTransferUnit({ ...product, unitOfMeasures: [], unitOfMeasureDetails: [] }, [packUnit])).toEqual({
      oid: 'uom-pack',
      name: 'Caja'
    });
  });

  it('should return null without an active catalog', () => {
    expect(resolveTransferUnit(product, [])).toBeNull();
  });
});
