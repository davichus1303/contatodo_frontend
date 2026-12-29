import { Product } from '../../domain/models/product.model';
import { ProductTransferFormModel } from '../dto/product-transfer-form.model';
import {
  toCreateProductTransferRequest,
  toUpdateProductTransferRequest
} from './product-transfer-request.mapper';

describe('product transfer request mapper', () => {
  const product: Product = {
    id: 'p1',
    name: 'Arroz',
    description: '',
    unitOfMeasures: ['uom-kg'],
    stock: 20,
    code: 'A001',
    realCost: 10,
    unitRealCost: 10,
    unitPublicCost: 15,
    isActive: true
  };

  const model: ProductTransferFormModel = {
    companyOid: 'c1',
    lines: [
      {
        product,
        quantity: 3,
        unitOfMeasureOid: 'uom-kg',
        unitOfMeasureName: 'Kilogramo',
        originBranchOid: 'b1',
        originBranchName: 'Norte',
        destinationBranchOid: 'b2',
        destinationBranchName: 'Centro'
      }
    ]
  };

  it('should build the backend create request with company and line snapshots', () => {
    expect(toCreateProductTransferRequest(model)).toEqual({
      companyOid: 'c1',
      products: [
        {
          productOid: 'p1',
          productName: 'Arroz',
          quantity: 3,
          unitOfMeasureOid: 'uom-kg',
          unitName: 'Kilogramo',
          originBranchOid: 'b1',
          originBranchName: 'Norte',
          destinationBranchOid: 'b2',
          destinationBranchName: 'Centro'
        }
      ]
    });
  });

  it('should omit the company for a session-scoped create request', () => {
    const request = toCreateProductTransferRequest({ ...model, companyOid: undefined });

    expect('companyOid' in request).toBeFalse();
  });

  it('should build the backend update request holding only the replacement lines', () => {
    const request = toUpdateProductTransferRequest(model);

    expect('companyOid' in request).toBeFalse();
    expect(request.products.length).toBe(1);
    expect(request.products[0].quantity).toBe(3);
  });
});
