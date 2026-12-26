import { Routes } from '@angular/router';
import { LoginComponent } from './features/login/login.component';
import { SalesHistoryComponent } from './features/sales/sales-history/sales-history.component';
import { NewSaleComponent } from './features/sales/new-sale/new-sale.component';
import { ProductsComponent } from './features/products/products.component';
import { AcquisitionsComponent } from './features/acquisitions/acquisitions.component';
import { NewAcquisitionComponent } from './features/acquisitions/new-acquisition/new-acquisition.component';
import { ProductTransfersComponent } from './features/product-transfers/product-transfers.component';
import { ProductTransferFormComponent } from './features/product-transfers/product-transfer-form/product-transfer-form.component';
import { AcquisitionTypeCatalogComponent } from './features/acquisition-type-catalog/acquisition-type-catalog.component';
import { UnitOfMeasureCatalogComponent } from './features/unit-of-measure-catalog/unit-of-measure-catalog.component';
import { BranchCatalogComponent } from './features/branch-catalog/branch-catalog.component';
import { PaymentMethodCatalogComponent } from './features/payment-method-catalog/payment-method-catalog.component';
import { DealsCatalogComponent } from './features/deals-catalog/deals-catalog.component';
import { RolesComponent } from './features/roles/roles.component';
import { UsersComponent } from './features/users/users.component';
import { CompanyCatalogComponent } from './features/company-catalog/company-catalog.component';
import { AccessDeniedComponent } from './features/access-denied/access-denied.component';
import { ProfileComponent } from './features/profile/profile.component';
import { AuthGuard } from './core/guards/auth.guard';
import { LoginGuard } from './core/guards/login.guard';
import { PermissionGuard } from './core/guards/permission.guard';
import { FirstLoginGuard } from './core/guards/first-login.guard';

export const routes: Routes = [
  {
    path: 'login',
    component: LoginComponent,
    canActivate: [LoginGuard]
  },
  {
    path: 'sales',
    component: NewSaleComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/sales' } }
  },
  {
    path: 'sales/new',
    redirectTo: '/sales',
    pathMatch: 'full'
  },
  {
    path: 'sales-history',
    component: SalesHistoryComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/sales-history' } }
  },
  {
    path: 'products',
    component: ProductsComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/products' } }
  },
  {
    path: 'acquisitions',
    component: AcquisitionsComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/acquisitions' } }
  },
  {
    path: 'acquisitions/new',
    component: NewAcquisitionComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/acquisitions' } }
  },
  {
    path: 'product-transfer/new',
    component: ProductTransferFormComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/product-transfer' } }
  },
  {
    path: 'product-transfer/edit/:id',
    component: ProductTransferFormComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/product-transfer' } }
  },
  {
    path: 'product-transfer',
    component: ProductTransfersComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/product-transfer' } }
  },
  {
    path: 'acquisition-type-catalog',
    component: AcquisitionTypeCatalogComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/acquisition-type-catalog' } }
  },
  {
    path: 'unit-of-measure-catalog',
    component: UnitOfMeasureCatalogComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/unit-of-measure-catalog' } }
  },
  {
    path: 'branch',
    component: BranchCatalogComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/branch' } }
  },
  {
    path: 'payment-method-catalog',
    component: PaymentMethodCatalogComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/payment-method-catalog' } }
  },
  {
    path: 'deals-catalog',
    component: DealsCatalogComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/deals-catalog' } }
  },
  {
    path: 'roles',
    component: RolesComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/roles' } }
  },
  {
    path: 'users',
    component: UsersComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/users' } }
  },
  {
    path: 'companies',
    component: CompanyCatalogComponent,
    canActivate: [AuthGuard, FirstLoginGuard, PermissionGuard],
    data: { permission: { moduleLink: '/companies' } }
  },
  {
    path: 'profile',
    component: ProfileComponent,
    canActivate: [AuthGuard]
  },
  {
    path: 'forbidden',
    component: AccessDeniedComponent,
    canActivate: [AuthGuard, FirstLoginGuard]
  },
  {
    path: '',
    redirectTo: '/sales',
    pathMatch: 'full'
  },
  {
    path: '**',
    redirectTo: '/sales'
  }
];
