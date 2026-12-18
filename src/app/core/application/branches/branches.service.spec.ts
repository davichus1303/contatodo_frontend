import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { BranchesService } from './branches.service';
import { HTTP_PORT } from '../ports/http.port';
import { Branch } from '../../domain/models/branch.model';
import { CreateBranchRequest, UpdateBranchRequest } from '../dto/branch-request.dto';
import { BRANCHES_URL } from '../../config/api-routes.constants';

describe('BranchesService', () => {
  let service: BranchesService;
  const httpMock = {
    get: jasmine.createSpy('get'),
    post: jasmine.createSpy('post'),
    put: jasmine.createSpy('put'),
    delete: jasmine.createSpy('delete')
  };

  const rawBranch = {
    id: ' b1 ',
    name: ' Sucursal Norte ',
    ubication: 'Lima',
    phoneNumber: '987654321',
    companyOid: 'company-1',
    isDelete: false,
    isActive: true
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: HTTP_PORT, useValue: httpMock }]
    });
    service = TestBed.inject(BranchesService);

    httpMock.get.calls.reset();
    httpMock.post.calls.reset();
    httpMock.put.calls.reset();
    httpMock.delete.calls.reset();
  });

  it('should fetch branches for the selected company and map them', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawBranch] }));

    let branches: Branch[] = [];
    service.getBranches('company-1').subscribe((response) => (branches = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(BRANCHES_URL, {
      params: { companyOid: 'company-1' }
    });
    expect(branches[0].id).toBe('b1');
    expect(branches[0].name).toBe('Sucursal Norte');
  });

  it('should omit the company parameter for a session-scoped read', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawBranch] }));

    service.getBranches().subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(BRANCHES_URL, {});
  });

  it('should fetch active branches from the dedicated endpoint', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawBranch] }));

    let branches: Branch[] = [];
    service.getActiveBranches('company-1').subscribe((response) => (branches = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(`${BRANCHES_URL}/active`, {
      params: { companyOid: 'company-1' }
    });
    expect(branches[0].id).toBe('b1');
  });

  it('should omit the company parameter for a session-scoped active read', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawBranch] }));

    service.getActiveBranches().subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(`${BRANCHES_URL}/active`, {});
  });

  it('should emit through the error channel when a branch violates the contract', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [{ id: '', name: 'Sucursal' }] }));

    let errored = false;
    service.getBranches('company-1').subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });

  it('should emit through the error channel when the payload is not a collection', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: { id: 'b1' } }));

    let errored = false;
    service.getBranches('company-1').subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });

  it('should create a branch through a POST and map the response', () => {
    const payload: CreateBranchRequest = {
      name: 'Sucursal Norte',
      ubication: 'Lima',
      phoneNumber: '987654321',
      companyOid: 'company-1'
    };
    httpMock.post.and.returnValue(of({ status: 200, message: 'OK', data: rawBranch }));

    let branch: Branch | undefined;
    service.createBranch(payload).subscribe((response) => (branch = response.data));

    expect(httpMock.post).toHaveBeenCalledWith(BRANCHES_URL, payload);
    expect(branch?.name).toBe('Sucursal Norte');
  });

  it('should update a branch through a PUT with the selected company', () => {
    const payload: UpdateBranchRequest = { name: 'Sucursal Sur' };
    httpMock.put.and.returnValue(of({ status: 200, message: 'OK', data: rawBranch }));

    service.updateBranch('b1', payload, 'company-1').subscribe();

    expect(httpMock.put).toHaveBeenCalledWith(`${BRANCHES_URL}/b1`, payload, {
      params: { companyOid: 'company-1' }
    });
  });

  it('should omit the company parameter for a session-scoped update', () => {
    const payload: UpdateBranchRequest = { isActive: false };
    httpMock.put.and.returnValue(of({ status: 200, message: 'OK', data: rawBranch }));

    service.updateBranch('b1', payload).subscribe();

    expect(httpMock.put).toHaveBeenCalledWith(`${BRANCHES_URL}/b1`, payload, {});
  });

  it('should delete a branch through DELETE without mapping the payload', () => {
    httpMock.delete.and.returnValue(of({ status: 200, message: 'OK', data: null }));

    service.deleteBranch('b1', 'company-1').subscribe();

    expect(httpMock.delete).toHaveBeenCalledWith(`${BRANCHES_URL}/b1`, {
      params: { companyOid: 'company-1' }
    });
  });
});
