import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CitasService } from './citas.service';
import { environment } from '../../../environments/environment';

describe('CitasService · cancelar (RF6)', () => {
  let servicio: CitasService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/citas/cita-1/cancelar`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(CitasService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('envía la categoría elegida de la lista (CR-01)', () => {
    servicio.cancelar('cita-1', { categoria: 'Viaje' }).subscribe();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ categoria: 'Viaje' });
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('con «Otro» envía también el motivo escrito, sin espacios en los extremos', () => {
    servicio.cancelar('cita-1', { categoria: 'Otro', motivo: '  Calamidad doméstica  ' }).subscribe();
    const req = http.expectOne(url);
    expect(req.request.body).toEqual({ categoria: 'Otro', motivo: 'Calamidad doméstica' });
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('no envía texto si la categoría no es «Otro»', () => {
    servicio.cancelar('cita-1', { categoria: 'Salud', motivo: 'texto sobrante' }).subscribe();
    const req = http.expectOne(url);
    expect(req.request.body).toEqual({ categoria: 'Salud' });
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('envía un cuerpo vacío cuando no hay justificación (cancelación del personal)', () => {
    servicio.cancelar('cita-1').subscribe();
    const req = http.expectOne(url);
    expect(req.request.body).toEqual({});
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
