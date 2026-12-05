import { Deal } from '@core/domain/models/deal.model';
import { Product } from '@core/domain/models/product.model';
import {
  buildOfferText,
  calculateLineTotal,
  findApplicableOffer,
  resolveUnitPrice
} from './sale-pricing.utils';

/**
 * Coverage for the offer tiering and line pricing rules used by the new sale
 * page.
 */
describe('sale pricing utils', () => {
  const product: Product = {
    id: 'product-1',
    name: 'Capibara',
    description: '',
    unitOfMeasures: ['uom-1'],
    stock: 10,
    code: '1',
    realCost: 25,
    unitRealCost: 25,
    unitPublicCost: 75,
    isActive: true
  };

  function deal(quantity: number, price: number): Deal {
    return {
      id: `deal-${quantity}`,
      productOid: 'product-1',
      unitOfMeasureOid: 'uom-1',
      quantity,
      price,
      companyOid: 'company-1',
      isActive: true,
      isDelete: false
    };
  }

  it('should not apply an offer below its threshold', () => {
    expect(findApplicableOffer([deal(3, 150)], 2)).toBeNull();
    expect(resolveUnitPrice(product, [deal(3, 150)], 2)).toBe(75);
  });

  it('should apply the highest reached tier', () => {
    const offers = [deal(2, 100), deal(5, 200)];

    expect(findApplicableOffer(offers, 6)?.quantity).toBe(5);
    expect(resolveUnitPrice(product, offers, 6)).toBe(40);
  });

  it('should treat the deal price as the package price', () => {
    const offers = [deal(2, 100)];

    expect(resolveUnitPrice(product, offers, 2)).toBe(50);
    expect(calculateLineTotal(product, offers, 3)).toBe(150);
  });

  it('should multiply the public price when no offer applies', () => {
    expect(calculateLineTotal(product, [], 4)).toBe(300);
  });

  it('should build the offer description with every placeholder resolved', () => {
    const template =
      'Oferta: “{{name}}” {{quantity}} x {{price}}$ desde {{from}} {{unit}} a {{unitPrice}}$';
    const text = buildOfferText(template, 'Capibara', deal(2, 100), 'Unidad');

    expect(text).toBe('Oferta: “Capibara” 2 x 100.00$ desde 2 Unidad a 50.00$');
  });
});
