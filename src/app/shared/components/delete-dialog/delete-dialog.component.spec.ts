import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Observable, of, throwError } from 'rxjs';
import { DeleteDialogComponent, DeleteDialogData } from './delete-dialog.component';
import { HTTP_PORT } from '@core/application/ports/http.port';
import { NotificationService } from '@core/application/notifications/notification.service';

describe('DeleteDialogComponent', () => {
  let component: DeleteDialogComponent;
  let fixture: ComponentFixture<DeleteDialogComponent>;
  let errorSpy: jasmine.Spy;
  let successSpy: jasmine.Spy;

  const spanishStockMessage = 'No se puede eliminar la sucursal porque existen productos asociados';
  const spanishDefaultMethodMessage = 'No se puede eliminar el metodo porque es el metodo por defecto.';

  const translations = {
    BRANCH_CATALOG: {
      MESSAGES: {
        ERROR_DELETING_WITH_STOCK: spanishStockMessage,
        ERROR_DELETING: 'Error al eliminar la sucursal'
      }
    },
    PAYMENT_METHOD_CATALOG: {
      MESSAGES: {
        ERROR_DELETING_DEFAULT: spanishDefaultMethodMessage,
        ERROR_DELETING: 'Error al eliminar el método de pago'
      }
    }
  };

  async function setup(deleteFn: () => Observable<unknown>): Promise<void> {
    errorSpy = jasmine.createSpy('error');
    successSpy = jasmine.createSpy('success');

    const data: DeleteDialogData = {
      titleKey: 'DELETE.TITLE',
      messageKey: 'DELETE.MESSAGE',
      entityName: 'Registro',
      cancelKey: 'DELETE.CANCEL',
      confirmKey: 'DELETE.DELETE',
      successMessageKey: 'DELETE.SUCCESS',
      errorMessageKey: 'DELETE.ERROR',
      deleteFn
    };

    await TestBed.configureTestingModule({
      imports: [DeleteDialogComponent, MatDialogModule],
      providers: [
        provideAnimationsAsync(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: jasmine.createSpy('close') } },
        { provide: HTTP_PORT, useValue: { get: () => of(translations) } },
        { provide: NotificationService, useValue: { error: errorSpy, success: successSpy } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(DeleteDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('should display the localized Spanish message for BRANCH_WITH_STOCK_ERROR', async () => {
    await setup(() => throwError(() => ({ error: { message: 'BRANCH_WITH_STOCK_ERROR' } })));

    component.confirm();

    expect(errorSpy).toHaveBeenCalledWith(spanishStockMessage);
    expect(successSpy).not.toHaveBeenCalled();
  });

  it('should display the localized Spanish message for PAYMENT_METHOD_DEFAULT_CANNOT_BE_DELETED', async () => {
    await setup(() => throwError(() => ({ error: { message: 'PAYMENT_METHOD_DEFAULT_CANNOT_BE_DELETED' } })));

    component.confirm();

    expect(errorSpy).toHaveBeenCalledWith(spanishDefaultMethodMessage);
    expect(successSpy).not.toHaveBeenCalled();
  });
});
