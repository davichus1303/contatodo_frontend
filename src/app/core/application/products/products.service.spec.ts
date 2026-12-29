import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ProductsService } from './products.service';
import { HTTP_PORT } from '../ports/http.port';
import { AuthService } from '../../auth/auth.service';
import { Product } from '../../domain/models/product.model';
import { ProductCreatePayload, ProductUpdatePayload } from '../dto/product-request.dto';
import { ProductPage } from '../dto/product-page.dto';
import { PRODUCTS_URL } from '../../config/api-routes.constants';

describe('ProductsService', () => {
  let service: ProductsService;
  const httpMock = {
    get: jasmine.createSpy('get'),
    post: jasmine.createSpy('post'),
    put: jasmine.createSpy('put'),
    delete: jasmine.createSpy('delete')
  };
  const authMock = {
    getUserInfo: jasmine.createSpy('getUserInfo').and.returnValue({ id: 'user-1' })
  };

  const rawProduct = {
    id: ' p1 ',
    name: ' Ceviche ',
    description: 'Fish dish',
    unitOfMeasures: ['uom-lt'],
    packSize: 12,
    stock: 10,
    code: 'P001',
    realCost: 8,
    unitRealCost: 8,
    unitPublicCost: 15,
    isActive: true,
    createdDate: '2026-01-01',
    updatedDate: '2026-01-01'
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: HTTP_PORT, useValue: httpMock },
        { provide: AuthService, useValue: authMock }
      ]
    });
    service = TestBed.inject(ProductsService);

    httpMock.get.calls.reset();
    httpMock.post.calls.reset();
    httpMock.put.calls.reset();
    httpMock.delete.calls.reset();
  });

  it('should fetch all products and deliver mapped domain models', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawProduct] }));

    let products: Product[] = [];
    service.getAllProducts().subscribe((response) => (products = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(PRODUCTS_URL, {
      params: { companyOid: undefined }
    });
    expect(products[0].id).toBe('p1');
    expect(products[0].name).toBe('Ceviche');
    expect(products[0].unitOfMeasures).toEqual(['uom-lt']);
    expect(products[0].packSize).toBe(12);
  });

  it('should send the companyOid param when a company is provided', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawProduct] }));

    service.getAllProducts('company-9').subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(PRODUCTS_URL, {
      params: { companyOid: 'company-9' }
    });
  });

  it('should fetch a products page with filters, sorting and pagination', () => {
    httpMock.get.and.returnValue(
      of({
        status: 200,
        message: 'OK',
        data: { content: [rawProduct], page: 1, size: 10, totalElements: 11, totalPages: 2 }
      })
    );

    let page: ProductPage | undefined;
    service
      .getProductsPage({
        companyOid: 'company-9',
        name: 'ceviche',
        sortBy: 'price',
        sortDirection: 'desc',
        page: 1,
        size: 10
      })
      .subscribe((response) => (page = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/page`, {
      params: {
        companyOid: 'company-9',
        name: 'ceviche',
        sortBy: 'price',
        sortDirection: 'desc',
        page: '1',
        size: '10'
      }
    });
    expect(page?.content[0].id).toBe('p1');
    expect(page?.totalElements).toBe(11);
    expect(page?.totalPages).toBe(2);
  });

  it('should send the page and size as strings when the optional filters are absent', () => {
    httpMock.get.and.returnValue(
      of({
        status: 200,
        message: 'OK',
        data: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }
      })
    );

    service.getProductsPage({ page: 0, size: 10 }).subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/page`, {
      params: {
        companyOid: undefined,
        name: undefined,
        sortBy: undefined,
        sortDirection: undefined,
        page: '0',
        size: '10'
      }
    });
  });

  it('should fetch available products with the userOid header and no company param', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawProduct] }));

    service.getAvailableProducts().subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/available`, {
      headers: { userOid: 'user-1' },
      params: { companyOid: undefined }
    });
  });

  it('should send the companyOid param when a company is provided', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawProduct] }));

    service.getAvailableProducts('company-9').subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/available`, {
      headers: { userOid: 'user-1' },
      params: { companyOid: 'company-9' }
    });
  });

  it('should fetch a product by id and map the single response', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: rawProduct }));

    let product: Product | undefined;
    service.getProductById('p1').subscribe((response) => (product = response.data));

    expect(product?.name).toBe('Ceviche');
  });

  it('should omit stock and branch filters on code, barcode and name lookups by default', () => {
    httpMock.get.and.callFake((url: string) =>
      of({
        status: 200,
        message: 'OK',
        data: url.includes('/name/') ? [rawProduct] : rawProduct
      })
    );

    service.getProductByCode('P001', 'company-9').subscribe();
    service.getProductByBarcode('7501234567890', 'company-9').subscribe();
    service.getProductsByName('Ceviche', 'company-9', 3).subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/code/P001`, {
      params: { companyOid: 'company-9', branchOid: undefined, onlyWithStock: undefined }
    });
    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/barcode/7501234567890`, {
      params: { companyOid: 'company-9', branchOid: undefined, onlyWithStock: undefined }
    });
    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/name/Ceviche`, {
      params: { companyOid: 'company-9', branchOid: undefined, onlyWithStock: undefined, limit: '3' }
    });
  });

  it('should send onlyWithStock and branchOid when requested by sales', () => {
    httpMock.get.and.callFake((url: string) =>
      of({
        status: 200,
        message: 'OK',
        data: url.includes('/name/') ? [rawProduct] : rawProduct
      })
    );
    const options = { onlyWithStock: true, branchOid: 'branch-1' };

    service.getProductByCode('P001', undefined, options).subscribe();
    service.getProductByBarcode('7501234567890', undefined, options).subscribe();
    service.getProductsByName('Ceviche', undefined, 3, options).subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/code/P001`, {
      params: { companyOid: undefined, branchOid: 'branch-1', onlyWithStock: 'true' }
    });
    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/barcode/7501234567890`, {
      params: { companyOid: undefined, branchOid: 'branch-1', onlyWithStock: 'true' }
    });
    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCTS_URL}/name/Ceviche`, {
      params: { companyOid: undefined, branchOid: 'branch-1', onlyWithStock: 'true', limit: '3' }
    });
  });

  it('should create a product and map the response', () => {
    const payload: ProductCreatePayload = {
      name: 'Ceviche',
      description: 'Fish dish',
      unitOfMeasures: ['uom-lt'],
      stock: 10,
      realCost: 8,
      unitRealCost: 8,
      unitPublicCost: 15
    };
    httpMock.post.and.returnValue(of({ status: 200, message: 'OK', data: rawProduct }));

    service.createProduct(payload).subscribe();

    expect(httpMock.post).toHaveBeenCalledWith(PRODUCTS_URL, payload);
  });

  it('should update a product and map the response', () => {
    const payload: ProductUpdatePayload = {
      name: 'Ceviche v2',
      description: 'Fish dish',
      unitOfMeasures: ['uom-lt'],
      stock: 5,
      realCost: 8,
      unitRealCost: 8,
      unitPublicCost: 15
    };
    httpMock.put.and.returnValue(of({ status: 200, message: 'OK', data: rawProduct }));

    service.updateProduct('p1', payload).subscribe();

    expect(httpMock.put).toHaveBeenCalledWith(`${PRODUCTS_URL}/p1`, payload);
  });

  it('should emit through the error channel when a product violates the contract', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [{ id: '', name: 'Ceviche' }] }));

    let errored = false;
    service.getAllProducts().subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });
});
