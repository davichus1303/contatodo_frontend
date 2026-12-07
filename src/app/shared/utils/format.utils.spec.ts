import { formatCurrency } from './format.utils';

describe('formatCurrency', () => {
  it('should format a positive amount without the slash in the currency symbol', () => {
    const result = formatCurrency(11540.33);

    expect(result).not.toContain('/');
    expect(result).toContain('S');
    expect(result).toContain('11,540.33');
  });

  it('should format zero and negative amounts without a slash', () => {
    expect(formatCurrency(0)).not.toContain('/');
    expect(formatCurrency(-25.5)).not.toContain('/');
  });
});
