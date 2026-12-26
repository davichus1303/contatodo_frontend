import { Deal } from '@core/domain/models/deal.model';
import { Product } from '@core/domain/models/product.model';
import {
  buildOfferProductText,
  buildOfferTierTexts,
  buildPromotionText,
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

  it('should price intermediate quantities with the reached tier unit price', () => {
    const offers = [deal(3, 200), deal(12, 720)];

    expect(resolveUnitPrice(product, offers, 4)).toBeCloseTo(200 / 3, 10);
    expect(calculateLineTotal(product, offers, 4)).toBe(266.67);
    expect(calculateLineTotal(product, offers, 12)).toBe(720);
    expect(calculateLineTotal(product, offers, 13)).toBe(780);
  });

  it('should describe a tier with its threshold and resulting unit price', () => {
    const template = 'desde {{from}} {{unit}} → ${{price}} (${{unitPrice}}/u.)';

    expect(buildOfferTierTexts(template, [deal(3, 200)], 'Unidad'))
      .toEqual(['desde 3 Unidad → $200.00 ($66.67/u.)']);
  });

  it('should describe every tier ordered by quantity ascending', () => {
    const template = 'desde {{from}} {{unit}} → ${{price}} (${{unitPrice}}/u.)';

    expect(buildOfferTierTexts(template, [deal(12, 720), deal(3, 200)], 'Unidad'))
      .toEqual([
        'desde 3 Unidad → $200.00 ($66.67/u.)',
        'desde 12 Unidad → $720.00 ($60.00/u.)'
      ]);
  });

  it('should join every tier into the product offer text', () => {
    const tiers = ['desde 3 Unidad → $200.00 ($66.67/u.)', 'desde 12 Unidad → $720.00 ($60.00/u.)'];

    expect(buildOfferProductText('{{name}}: {{tiers}}', 'Capibara', tiers, ' · '))
      .toBe('Capibara: desde 3 Unidad → $200.00 ($66.67/u.) · desde 12 Unidad → $720.00 ($60.00/u.)');
  });

  it('should build the promotion label of the applied tier', () => {
    const template = '{{quantity}} × ${{price}} (${{unitPrice}}/u.)';

    expect(buildPromotionText(template, deal(3, 200))).toBe('3 × $200.00 ($66.67/u.)');
  });
});
