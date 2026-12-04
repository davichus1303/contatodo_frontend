import { Component, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '@core/auth/auth.service';
import { ModulesService } from '@core/application/modules/modules.service';
import { Module } from '@core/domain/models/module.model';
import { Router } from '@angular/router';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { MODULES_NAVIGATION_CONSTANTS } from '@shared/constants/modules-navigation.constants';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

/**
 * Modules navigation component displayed at the top of authenticated pages.
 */
@Component({
  selector: 'app-modules-navigation',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatDividerModule,
    MatTooltipModule
  ],
  templateUrl: './modules-navigation.component.html',
  styleUrls: ['./modules-navigation.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ModulesNavigationComponent {
  readonly authService = inject(AuthService);
  readonly modulesService = inject(ModulesService);
  readonly router = inject(Router);
  readonly i18nService = inject(I18nService);
  readonly permissionService = inject(PermissionService);

  modules = signal<Module[]>([]);
  isLoading = signal<boolean>(false);
  menuOpen = signal<boolean>(false);
  currentView = signal<'full' | 'catalogs'>('full');

  visibleModules(): Module[] {
    return this.modules().filter(m => this.permissionService.has(m.id, GENERAL_CONSTANTS.PERMISSION_FLAGS.VIEW));
  }

  getCatalogModules(): Module[] {
    return this.visibleModules().filter(m => m.category === MODULES_NAVIGATION_CONSTANTS.CATEGORIES.CATALOG);
  }

  getNonCatalogModules(): Module[] {
    return this.visibleModules().filter(m => !m.category || m.category !== MODULES_NAVIGATION_CONSTANTS.CATEGORIES.CATALOG);
  }

  /**
   * Opens the modules menu and loads modules if not already loaded.
   */
  openMenu(): void {
    if (this.modules().length === 0 && !this.isLoading()) {
      this.loadModules();
    }
    this.menuOpen.set(true);
  }

  /**
   * Loads modules from the backend.
   */
  private loadModules(): void {
    this.isLoading.set(true);
    this.modulesService.getModules().subscribe({
      next: (response: ApiResponse<Module[]>) => {
        if (response.status === 200 && response.data) {
          this.modules.set(response.data);
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  /**
   * Navigates to the specified module route.
   *
   * @param link Module route.
   */
  navigateToModule(link: string): void {
    this.router.navigate([link]);
    this.menuOpen.set(false);
  }

  /**
   * Shows the catalogs submenu.
   */
  showCatalogs(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.currentView.set('catalogs');
  }

  /**
   * Shows the full menu.
   */
  showFullMenu(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.currentView.set('full');
  }

  /**
   * Navigates to the profile page of the authenticated user.
   */
  goToProfile(): void {
    this.router.navigate(['/profile']);
  }

  /**
   * Logs out the current user.
   */
  logout(): void {
    this.authService.logout();
  }
}
