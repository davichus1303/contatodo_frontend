import { DomainError, domainError } from '../../domain/errors/domain-error';
import { createProduct, Product } from '../../domain/models/product.model';
import { err, ok, Result } from '../../domain/result';
import { isRecord } from '../../domain/validation/primitive.rules';
import { ProductPage } from '../dto/product-page.dto';

/**
 * Maps a raw products collection payload to validated domain products.
 *
 * The payload must be an array; every element goes through
 * {@link createProduct}. Fail-fast for catalogs: if any element violates the
 * domain contract, none of them is delivered and every violation is returned
 * with its collection index for context.
 *
 * @param raw Raw `data` payload, typically the API response body.
 * @returns Successful result with the products, or every violation found.
 */
export function mapProducts(raw: unknown): Result<Product[], readonly DomainError[]> {
  if (!Array.isArray(raw)) {
    return err([domainError('products', 'Products payload must be an array.')]);
  }

  const products: Product[] = [];
  const errors: DomainError[] = [];

  raw.forEach((item, index) => {
    const mapped = createProduct(item);

    if (mapped.ok) {
      products.push(mapped.value);
      return;
    }

    errors.push(
      ...mapped.error.map((error) => domainError(`products[${index}].${error.field}`, error.message))
    );
  });

  if (errors.length > 0) {
    return err(errors);
  }

  return ok(products);
}

/**
 * Maps a raw paginated products payload to a validated {@link ProductPage}.
 *
 * The payload must be an object whose {@code content} is a valid products
 * array and whose pagination counters are finite numbers. Every violation is
 * accumulated before failing.
 *
 * @param raw Raw `data` payload of the paged endpoint.
 * @returns Successful result with the page, or every violation found.
 */
export function mapProductPage(raw: unknown): Result<ProductPage, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('page', 'Product page payload must be an object.')]);
  }

  const errors: DomainError[] = [];
  const content = mapProducts(raw['content']);

  if (!content.ok) {
    errors.push(...content.error);
  }

  const counters: Record<string, number> = {};
  for (const field of ['page', 'size', 'totalElements', 'totalPages'] as const) {
    const value = raw[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors.push(domainError(field, `Product page ${field} must be a finite number.`));
    } else {
      counters[field] = value;
    }
  }

  if (errors.length > 0 || !content.ok) {
    return err(errors);
  }

  return ok({
    content: content.value,
    page: counters['page'],
    size: counters['size'],
    totalElements: counters['totalElements'],
    totalPages: counters['totalPages']
  });
}
