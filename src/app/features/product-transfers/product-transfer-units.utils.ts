import { Product } from '@core/domain/models/product.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';

/**
 * Unit of measure resolved for a transfer line.
 */
export interface TransferUnit {
  readonly oid: string;
  readonly name: string;
}

/**
 * Resolves the unit used to move a product between branches.
 *
 * <p>Units declared by the product and present in the active company catalog
 * are preferred, with base units ahead of pack units to avoid pack conversion
 * failures. When the product declares no usable unit, the catalog's first base
 * unit (or its first unit) is used.</p>
 *
 * @param product Product being transferred.
 * @param units Active units of measure of the company.
 * @returns Resolved unit, or null when the catalog is empty.
 */
export function resolveTransferUnit(product: Product, units: readonly UnitOfMeasure[]): TransferUnit | null {
  if (units.length === 0) {
    return null;
  }

  const byOid = new Map(units.map((unit) => [unit.id, unit] as const));
  const details = (product.unitOfMeasureDetails ?? []).filter((detail) => byOid.has(detail.oid));
  const declared = [
    ...details.map((detail) => ({ oid: detail.oid, name: detail.name, isPack: detail.isPack === true })),
    ...product.unitOfMeasures
      .filter((oid) => byOid.has(oid))
      .map((oid) => ({ oid, name: byOid.get(oid)?.name ?? '', isPack: byOid.get(oid)?.isPack === true }))
  ];

  const baseUnit = declared.find((unit) => !unit.isPack);
  const selected = baseUnit ?? declared[0];
  if (selected) {
    const catalogUnit = byOid.get(selected.oid);
    return { oid: selected.oid, name: catalogUnit?.name || selected.name };
  }

  const fallback = units.find((unit) => !unit.isPack) ?? units[0];
  return fallback ? { oid: fallback.id, name: fallback.name } : null;
}
