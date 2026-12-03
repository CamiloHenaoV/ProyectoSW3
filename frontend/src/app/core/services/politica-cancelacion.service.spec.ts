import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PoliticaCancelacionService } from './politica-cancelacion.service';
import { environment } from '../../../environments/environment';

describe('PoliticaCancelacionService (CR-01)', () => {
  let servicio: PoliticaCancelacionService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/politica-cancelacion`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(PoliticaCancelacionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('consulta el plazo vigente', () => {
    let horas = 0;
    servicio.obtener().subscribe((p) => (horas = p.horasAnticipacion));
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush({ horasAnticipacion: 24, fechaActualizacion: null });
    expect(horas).toBe(24);
  });

  it('envía el nuevo plazo en horas', () => {
    servicio.actualizar(72).subscribe();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ horasAnticipacion: 72 });
    req.flush({ horasAnticipacion: 72 });
  });
});
