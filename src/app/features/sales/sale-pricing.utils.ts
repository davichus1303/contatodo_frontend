import { Deal } from '@core/domain/models/deal.model';
import { Product } from '@core/domain/models/product.model';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

/**
 * Rounds a monetary value to two decimals.
 *
 * @param value Value to round.
 * @returns Rounded value.
 */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Finds the offer tier that applies to a sold quantity.
 *
 * <p>A tier applies once the sold quantity reaches its threshold. When several
 * tiers apply, the one with the highest threshold wins because it carries the
 * best per-product price.</p>
 *
 * @param offers Offers available for the product.
 * @param quantity Sold quantity.
 * @returns The applicable offer, or null when none applies.
 */
export function findApplicableOffer(offers: readonly Deal[], quantity: number): Deal | null {
  const eligible = offers.filter(
    (offer) => Number.isFinite(offer.quantity) && offer.quantity > 0 && offer.quantity <= quantity
  );

  if (eligible.length === 0) {
    return null;
  }

  return eligible.reduce((best, current) => (current.quantity > best.quantity ? current : best));
}

/**
 * Resolves the per-product price for a quantity.
 *
 * <p>A deal's `quantity` and `price` form a package: the packaged price is the
 * offer `price`, so the per-product price is `price / quantity`. Without an
 * applicable offer the product's public price is used.</p>
 *
 * @param product Product being sold.
 * @param offers Offers available for the product.
 * @param quantity Sold quantity.
 * @returns Per-product price.
 */
export function resolveUnitPrice(product: Product, offers: readonly Deal[], quantity: number): number {
  const offer = findApplicableOffer(offers, quantity);

  if (!offer) {
    return product.unitPublicCost;
  }

  return resolveOfferUnitPrice(offer);
}

/**
 * Resolves the per-product price of an offer tier.
 *
 * @param offer Offer tier whose package price and quantity define the price.
 * @returns Per-product price of the tier.
 */
export function resolveOfferUnitPrice(offer: Deal): number {
  if (!Number.isFinite(offer.price) || offer.quantity <= 0) {
    return offer.price;
  }

  return offer.price / offer.quantity;
}

/**
 * Calculates the partial price of a sale line.
 *
 * @param product Product being sold.
 * @param offers Offers available for the product.
 * @param quantity Sold quantity.
 * @returns Partial price rounded to two decimals.
 */
export function calculateLineTotal(product: Product, offers: readonly Deal[], quantity: number): number {
  return roundMoney(resolveUnitPrice(product, offers, quantity) * quantity);
}

/**
 * Builds the human-readable description of one offer tier.
 *
 * @param template Translation template with `{{quantity}}`, `{{price}}`,
 * `{{from}}`, `{{unit}}` and `{{unitPrice}}` placeholders.
 * @param offer Offer tier to describe.
 * @param unitName Unit of measure name.
 * @returns Resolved tier text.
 */
export function buildOfferTierText(template: string, offer: Deal, unitName: string): string {
  return fillTemplate(template, tierReplacements(offer, unitName));
}

/**
 * Builds one description per offer tier, ordered by quantity ascending.
 *
 * @param template Translation template for a single tier.
 * @param offers Offer tiers to describe.
 * @param unitName Unit of measure name.
 * @returns Every tier description in ascending quantity order.
 */
export function buildOfferTierTexts(
  template: string,
  offers: readonly Deal[],
  unitName: string
): readonly string[] {
  return [...offers]
    .filter((offer) => Number.isFinite(offer.quantity) && offer.quantity > 0)
    .sort((first, second) => first.quantity - second.quantity)
    .map((offer) => buildOfferTierText(template, offer, unitName));
}

/**
 * Builds the product line of the offers box with every tier joined together.
 *
 * @param template Translation template with `{{name}}` and `{{tiers}}`.
 * @param productName Product name.
 * @param tierTexts Resolved tier descriptions.
 * @param separator Text placed between tier descriptions.
 * @returns Resolved product offer text.
 */
export function buildOfferProductText(
  template: string,
  productName: string,
  tierTexts: readonly string[],
  separator: string
): string {
  return fillTemplate(template, {
    name: productName,
    tiers: tierTexts.join(separator)
  });
}

/**
 * Builds the promotion label of the tier applied to a sale line.
 *
 * @param template Translation template with `{{quantity}}`, `{{price}}` and
 * `{{unitPrice}}` placeholders.
 * @param offer Applied offer tier.
 * @returns Resolved promotion text.
 */
export function buildPromotionText(template: string, offer: Deal): string {
  return fillTemplate(template, tierReplacements(offer, ''));
}

/**
 * Builds the placeholder values shared by every offer description.
 *
 * @param offer Offer tier to describe.
 * @param unitName Unit of measure name.
 * @returns Placeholder values indexed by key.
 */
function tierReplacements(offer: Deal, unitName: string): Record<string, string> {
  return {
    quantity: formatNumber(offer.quantity),
    price: formatMoneyValue(offer.price),
    from: formatNumber(offer.quantity),
    unit: unitName,
    unitPrice: formatMoneyValue(resolveOfferUnitPrice(offer))
  };
}

/**
 * Replaces every `{{key}}` placeholder of a template.
 *
 * @param template Template with `{{key}}` placeholders.
 * @param replacements Values indexed by placeholder key.
 * @returns Resolved text.
 */
function fillTemplate(template: string, replacements: Record<string, string>): string {
  return Object.entries(replacements).reduce(
    (text, [key, value]) => text.replace(new RegExp(`{{\\s*${key}\\s*}}`, 'g'), value),
    template
  );
}

/**
 * Formats a number without unnecessary decimals.
 *
 * @param value Number to format.
 * @returns Formatted number.
 */
export function formatNumber(value: number): string {
  return Number.isFinite(value)
    ? value.toLocaleString(GENERAL_CONSTANTS.CURRENCY.LOCALE, { maximumFractionDigits: 2 })
    : '0';
}

/**
 * Formats a monetary value with two decimals.
 *
 * @param value Value to format.
 * @returns Formatted value.
 */
export function formatMoneyValue(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : '0.00';
}
