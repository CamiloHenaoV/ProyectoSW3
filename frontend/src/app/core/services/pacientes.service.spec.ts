import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { CompletarPerfilPacienteRequest } from '../models/paciente.model';
import { PacientesService } from './pacientes.service';

describe('PacientesService · completar perfil', () => {
  let servicio: PacientesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(PacientesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('envía solo los datos del perfil al endpoint autenticado', () => {
    const request: CompletarPerfilPacienteRequest = {
      nombre: 'Ana Gómez',
      documentoIdentidad: '1061234567',
      telefono: '3001234567'
    };

    servicio.completarPerfil(request).subscribe();

    const req = http.expectOne(`${environment.apiUrl}/pacientes/registro`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    expect(req.request.body.password).toBeUndefined();
    expect(req.request.body.email).toBeUndefined();
    req.flush({});
  });
});
