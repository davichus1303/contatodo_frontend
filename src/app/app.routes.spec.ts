import { Route } from '@angular/router';
import { routes } from './app.routes';
import { NewSaleComponent } from './features/sales/new-sale/new-sale.component';
import { SalesHistoryComponent } from './features/sales/sales-history/sales-history.component';
import { BranchCatalogComponent } from './features/branch-catalog/branch-catalog.component';

/**
 * Guards the module split between the new sale page and the sales history.
 *
 * The new sale is the sales module entry point at {@code /sales}, while the
 * history lives in its own module and is only reachable through the
 * {@code /sales-history} permission. A role with sales access but without the
 * history module must not be able to reach it.
 */
describe('app routes', () => {
  function findRoute(path: string): Route | undefined {
    return routes.find((route) => route.path === path);
  }

  it('should render the new sale page at /sales under the sales module', () => {
    const route = findRoute('sales');

    expect(route?.component).toBe(NewSaleComponent);
    expect(route?.data?.['permission']).toEqual({ moduleLink: '/sales' });
  });

  it('should render the sales history at /sales-history under its own module', () => {
    const route = findRoute('sales-history');

    expect(route?.component).toBe(SalesHistoryComponent);
    expect(route?.data?.['permission']).toEqual({ moduleLink: '/sales-history' });
  });

  it('should render the branch catalog at /branch under its own module', () => {
    const route = findRoute('branch');

    expect(route?.component).toBe(BranchCatalogComponent);
    expect(route?.data?.['permission']).toEqual({ moduleLink: '/branch' });
  });

  it('should redirect the legacy /sales/new link to the new sale page', () => {
    const route = findRoute('sales/new');

    expect(route?.redirectTo).toBe('/sales');
    expect(route?.pathMatch).toBe('full');
  });

  it('should land the root and wildcard routes on the new sale page', () => {
    expect(findRoute('')?.redirectTo).toBe('/sales');
    expect(findRoute('**')?.redirectTo).toBe('/sales');
  });
});
