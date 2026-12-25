import { extractApiErrorMessage } from './api-error';

describe('extractApiErrorMessage', () => {
  it('should return the backend message when the body carries a truthy string', () => {
    const error = { error: { message: 'Stock insuficiente' } };

    expect(extractApiErrorMessage(error, 'fallback')).toBe('Stock insuficiente');
  });

  it('should return the fallback when the body is absent', () => {
    expect(extractApiErrorMessage({}, 'fallback')).toBe('fallback');
    expect(extractApiErrorMessage(null, 'fallback')).toBe('fallback');
    expect(extractApiErrorMessage(undefined, 'fallback')).toBe('fallback');
  });

  it('should return the fallback when the body has no message field', () => {
    expect(extractApiErrorMessage({ error: {} }, 'fallback')).toBe('fallback');
  });

  it('should return the fallback for empty-string messages (legacy truthy check)', () => {
    expect(extractApiErrorMessage({ error: { message: '' } }, 'fallback')).toBe('fallback');
  });

  it('should return the fallback for non-string messages (legacy truthy check)', () => {
    expect(extractApiErrorMessage({ error: { message: null } }, 'fallback')).toBe('fallback');
    expect(extractApiErrorMessage({ error: { message: 42 } }, 'fallback')).toBe('fallback');
  });

  it('should handle string bodies by returning the fallback', () => {
    expect(extractApiErrorMessage({ error: 'Internal Server Error' }, 'fallback')).toBe('fallback');
  });

  it('should translate known backend error codes when a translator is provided', () => {
    const error = { error: { message: 'BRANCH_WITH_STOCK_ERROR' } };
    const translate = jasmine.createSpy('translate').and.returnValue(
      'No se puede eliminar la sucursal porque existen productos con existencias en esa sucursal'
    );

    const message = extractApiErrorMessage(error, 'fallback', translate);

    expect(translate).toHaveBeenCalledWith('BRANCH_CATALOG.MESSAGES.ERROR_DELETING_WITH_STOCK');
    expect(message).toBe(
      'No se puede eliminar la sucursal porque existen productos con existencias en esa sucursal'
    );
  });

  it('should return the raw backend code when no translator is provided', () => {
    expect(extractApiErrorMessage({ error: { message: 'BRANCH_WITH_STOCK_ERROR' } }, 'fallback'))
      .toBe('BRANCH_WITH_STOCK_ERROR');
  });

  it('should not treat inherited Object keys as translatable error codes', () => {
    const error = { error: { message: 'toString' } };
    const translate = jasmine.createSpy('translate').and.returnValue('translated');

    expect(extractApiErrorMessage(error, 'fallback', translate)).toBe('toString');
    expect(translate).not.toHaveBeenCalled();
  });

  it('should translate PAYMENT_METHOD_DEFAULT_CANNOT_BE_DELETED when a translator is provided', () => {
    const error = { error: { message: 'PAYMENT_METHOD_DEFAULT_CANNOT_BE_DELETED' } };
    const translate = jasmine.createSpy('translate').and.returnValue(
      'No se puede eliminar el metodo porque es el metodo por defecto.'
    );

    const message = extractApiErrorMessage(error, 'fallback', translate);

    expect(translate).toHaveBeenCalledWith('PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_DELETING_DEFAULT');
    expect(message).toBe('No se puede eliminar el metodo porque es el metodo por defecto.');
  });

  it('should define the Spanish messages for the protected delete errors in es.json', async () => {
    const response = await fetch('/assets/i18n/es.json');
    const dictionary = await response.json();

    expect(dictionary.BRANCH_CATALOG.MESSAGES.ERROR_DELETING_WITH_STOCK).toBe(
      'No se puede eliminar la sucursal porque existen productos asociados'
    );
    expect(dictionary.PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_DELETING_DEFAULT).toBe(
      'No se puede eliminar el metodo porque es el metodo por defecto.'
    );
  });
});
