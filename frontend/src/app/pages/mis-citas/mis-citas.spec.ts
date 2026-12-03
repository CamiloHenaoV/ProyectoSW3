import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MisCitasPage } from './mis-citas';
import { CitaListado } from '../../core/models/cita.model';
import { environment } from '../../../environments/environment';

// 2026-03-10 15:00 UTC = 10:00 en Colombia; el límite de 48 h es el 12/03 a las 10:00.
const AHORA = new Date('2026-03-10T15:00:00Z');
const URL_MIS_CITAS = `${environment.apiUrl}/citas/mis-citas`;
const URL_CANCELAR = `${environment.apiUrl}/citas/lejana/cancelar`;
const URL_POLITICA = `${environment.apiUrl}/politica-cancelacion`;

const lejana: CitaListado = {
  id: 'lejana',
  medicoId: 'm1',
  nombreMedico: 'Dra. Ana Restrepo',
  fecha: '2026-03-20T00:00:00',
  horaInicio: '09:00:00',
  horaFin: '09:30:00',
  estado: 'Agendada',
  pacienteId: 'p1'
};
const cercana: CitaListado = { ...lejana, id: 'cercana', fecha: '2026-03-11T00:00:00' };

describe('MisCitasPage · cancelar cita (RF6 + CR-01)', () => {
  let fixture: ComponentFixture<MisCitasPage>;
  let http: HttpTestingController;
  let el: HTMLElement;

  function crear(horasAnticipacion = 48): void {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AHORA);
    TestBed.configureTestingModule({
      imports: [MisCitasPage],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MisCitasPage);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(URL_POLITICA).flush({ horasAnticipacion, fechaActualizacion: null });
    http.expectOne(URL_MIS_CITAS).flush([lejana, cercana]);
    fixture.detectChanges();
  }

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  const boton = (texto: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === texto);

  const elegir = (categoria: string) => {
    const select = el.querySelector('.cancelar-panel select') as HTMLSelectElement;
    select.value = categoria;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  const escribirMotivo = (texto: string) => {
    const area = el.querySelector('textarea')!;
    area.value = texto;
    area.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  const abrirFormulario = () => {
    boton('Cancelar')!.click();
    fixture.detectChanges();
  };

  describe('con el plazo por defecto (48 h)', () => {
    beforeEach(() => crear(48));

    it('abre un formulario con la lista de justificaciones en lugar de cancelar de inmediato', () => {
      abrirFormulario();

      const opciones = Array.from(el.querySelectorAll('.cancelar-panel option')).map((o) => o.textContent?.trim());
      expect(opciones).toEqual(['Elige una opción', 'Viaje', 'Salud', 'Trabajo', 'Otro (escribe el motivo)']);
      expect(el.querySelector('textarea')).toBeNull();
      expect(el.querySelector('.regla-plazo')?.textContent).toContain('48 horas (2 días)');
      http.expectNone(URL_CANCELAR);
    });

    it('no cancela si no se elige una justificación y muestra el error', () => {
      abrirFormulario();

      boton('Confirmar cancelación')!.click();
      fixture.detectChanges();

      http.expectNone(URL_CANCELAR);
      expect(el.querySelector('.error-campo')?.textContent).toContain('Elige');
    });

    it('envía la categoría elegida, cierra el formulario y recarga las citas', () => {
      abrirFormulario();
      elegir('Viaje');

      boton('Confirmar cancelación')!.click();
      const req = http.expectOne(URL_CANCELAR);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ categoria: 'Viaje' });
      req.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();

      http.expectOne(URL_MIS_CITAS).flush([{ ...lejana, estado: 'Cancelada', motivoCancelacion: 'Viaje' }, cercana]);
      fixture.detectChanges();

      expect(el.querySelector('.cancelar-panel')).toBeNull();
      expect(el.querySelector('.aviso--exito')?.textContent).toContain('se canceló');
      expect(el.querySelector('.motivo')?.textContent).toContain('Viaje');
    });

    it('con «Otro» pide escribir el motivo y lo envía', () => {
      abrirFormulario();
      elegir('Otro');
      expect(el.querySelector('textarea')).not.toBeNull();

      boton('Confirmar cancelación')!.click();
      fixture.detectChanges();
      http.expectNone(URL_CANCELAR);
      expect(el.querySelector('.error-campo')?.textContent).toContain('escribe el motivo');

      escribirMotivo('Calamidad doméstica');
      boton('Confirmar cancelación')!.click();
      const req = http.expectOne(URL_CANCELAR);
      expect(req.request.body).toEqual({ categoria: 'Otro', motivo: 'Calamidad doméstica' });
      req.flush(null, { status: 204, statusText: 'No Content' });
      http.expectOne(URL_MIS_CITAS).flush([]);
    });

    it('muestra dentro del formulario el error que devuelve la API (409) y vuelve a leer el plazo', () => {
      abrirFormulario();
      elegir('Salud');

      boton('Confirmar cancelación')!.click();
      http
        .expectOne(URL_CANCELAR)
        .flush({ detail: 'Solo puedes cancelar una cita con al menos 72 horas (3 días) de anticipación.' }, { status: 409, statusText: 'Conflict' });
      http.expectOne(URL_POLITICA).flush({ horasAnticipacion: 72 });
      fixture.detectChanges();

      expect(el.querySelector('.cancelar-panel .aviso--error')?.textContent).toContain('72 horas');
      expect(el.querySelector('.cancelar-panel')).not.toBeNull();
      expect(fixture.componentInstance.horasAnticipacion()).toBe(72);
    });

    it('«Volver» descarta el formulario sin cancelar', () => {
      abrirFormulario();

      boton('Volver')!.click();
      fixture.detectChanges();

      expect(el.querySelector('.cancelar-panel')).toBeNull();
      http.expectNone(URL_CANCELAR);
    });

    it('no abre el formulario para una cita fuera del plazo y muestra el plazo vigente', () => {
      fixture.componentInstance.cancelar('cercana');
      fixture.detectChanges();

      expect(el.querySelector('.cancelar-panel')).toBeNull();
      expect(el.querySelector('.aviso--error')?.textContent).toContain('48 horas (2 días)');
    });
  });

  describe('con un plazo configurado por el administrador (CR-01)', () => {
    it('con 12 horas permite cancelar la cita de mañana (23 h antes)', () => {
      crear(12);

      fixture.componentInstance.cancelar('cercana');
      fixture.detectChanges();

      expect(el.querySelector('.cancelar-panel')).not.toBeNull();
      expect(el.querySelector('.regla-plazo')?.textContent).toContain('12 horas');
    });

    it('con 240 horas tampoco permite cancelar la cita del 20 de marzo (239 h antes)', () => {
      crear(240);

      fixture.componentInstance.cancelar('lejana');
      fixture.detectChanges();

      expect(el.querySelector('.cancelar-panel')).toBeNull();
      expect(el.querySelector('.aviso--error')?.textContent).toContain('240 horas (10 días)');
    });
  });
});
