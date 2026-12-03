import { Component, computed, inject, signal } from '@angular/core';
import { CitasService } from '../../core/services/citas.service';
import { fechaLarga, formatearHora, hoyLocal, sumarDias } from '../../core/utils/fechas';
import {
  CATEGORIAS_CANCELACION,
  HORAS_ANTICIPACION_POR_DEFECTO,
  LONGITUD_MAXIMA_MOTIVO,
  describirPlazo,
  mensajeErrorJustificacion,
  mensajePlazoCancelacion,
  puedeCancelarCita,
  validarJustificacion
} from '../../core/utils/cancelacion';
import { PoliticaCancelacionService } from '../../core/services/politica-cancelacion.service';
import { SelectField } from '../../shared/atoms/select-field/select-field';
import { mensajeDeError } from '../../core/utils/http-errores';
import { ordenarRecientesPrimero } from '../../core/utils/filtros-citas';
import { CitaListado, FranjaDisponible } from '../../core/models/cita.model';
import { TablaCitas } from '../../shared/organisms/tabla-citas/tabla-citas';
import { SelectorFranjas } from '../../shared/organisms/selector-franjas/selector-franjas';
import { InputField } from '../../shared/atoms/input-field/input-field';
import { Button } from '../../shared/atoms/button/button';
import { TextareaField } from '../../shared/atoms/textarea-field/textarea-field';

@Component({
  selector: 'app-mis-citas',
  imports: [TablaCitas, SelectorFranjas, InputField, TextareaField, SelectField, Button],
  templateUrl: './mis-citas.html',
  styleUrl: './mis-citas.scss'
})

export class MisCitasPage {
  private citasService = inject(CitasService);
  private politicaService = inject(PoliticaCancelacionService);

  citas = signal<CitaListado[]>([]);
  mensaje = signal('');
  mensajeEsError = signal(false);
  mensajeEsExito = signal(false);
  citaReagendando = signal<CitaListado | null>(null);
  fechaReagendar = signal(this.fechaManana());
  franjas = signal<FranjaDisponible[]>([]);
  franjaSeleccionada = signal<FranjaDisponible | null>(null);
  cargandoFranjas = signal(false);

  // Cancelación de citas (RF6 + CR-01)
  readonly longitudMaximaMotivo = LONGITUD_MAXIMA_MOTIVO;
  readonly categorias = [...CATEGORIAS_CANCELACION];
  /** Plazo vigente que definió el administrador; mientras llega se usa el valor por defecto. */
  horasAnticipacion = signal(HORAS_ANTICIPACION_POR_DEFECTO);
  plazoTexto = computed(() => describirPlazo(this.horasAnticipacion()));
  citaCancelando = signal<CitaListado | null>(null);
  categoriaCancelacion = signal('');
  motivoCancelacion = signal('');
  motivoTocado = signal(false);
  cancelando = signal(false);
  errorCancelacion = signal('');
  esOtro = computed(() => this.categoriaCancelacion() === 'Otro');
  errorMotivo = computed(() =>
    this.motivoTocado()
      ? mensajeErrorJustificacion(validarJustificacion(this.categoriaCancelacion(), this.motivoCancelacion()))
      : ''
  );

  ngOnInit(): void {
    this.cargarPolitica();
    this.cargarCitas();
  }

  cancelar(citaId: string): void {
    const cita = this.citas().find((item) => item.id === citaId);
    if (!cita) {
      this.avisar('No se encontró la cita que deseas cancelar.', 'error');
      return;
    }
    if (!puedeCancelarCita(cita, this.horasAnticipacion())) {
      this.avisar(mensajePlazoCancelacion(this.horasAnticipacion()), 'error');
      return;
    }

    this.citaReagendando.set(null);
    this.categoriaCancelacion.set('');
    this.motivoCancelacion.set('');
    this.motivoTocado.set(false);
    this.errorCancelacion.set('');
    this.mensaje.set('');
    this.citaCancelando.set(cita);
  }

  confirmarCancelacion(): void {
    const cita = this.citaCancelando();
    if (!cita || this.cancelando()) {
      return;
    }

    this.motivoTocado.set(true);
    if (validarJustificacion(this.categoriaCancelacion(), this.motivoCancelacion())) {
      return;
    }
    if (!puedeCancelarCita(cita, this.horasAnticipacion())) {
      this.errorCancelacion.set(mensajePlazoCancelacion(this.horasAnticipacion()));
      return;
    }

    this.cancelando.set(true);
    this.errorCancelacion.set('');
    this.citasService
      .cancelar(cita.id, { categoria: this.categoriaCancelacion(), motivo: this.motivoCancelacion() })
      .subscribe({
      next: () => {
        this.cancelando.set(false);
        this.cerrarCancelacion();
        this.avisar('La cita se canceló. El horario quedó libre para otro paciente.', 'exito');
        this.cargarCitas(false);
      },
      error: (err) => {
        this.cancelando.set(false);
        this.errorCancelacion.set(mensajeDeError(err, 'No fue posible cancelar la cita.'));
        // Si el administrador cambió el plazo mientras tanto, se toma el vigente.
        this.cargarPolitica();
      }
    });
  }

  elegirCategoria(categoria: string): void {
    this.categoriaCancelacion.set(categoria);
    if (categoria !== 'Otro') this.motivoCancelacion.set('');
  }

  cerrarCancelacion(): void {
    this.citaCancelando.set(null);
    this.categoriaCancelacion.set('');
    this.motivoCancelacion.set('');
    this.motivoTocado.set(false);
    this.errorCancelacion.set('');
  }

  descripcionCita(cita: CitaListado): string {
    return `${fechaLarga(cita.fecha)} a las ${formatearHora(cita.horaInicio)}`;
  }
  
  iniciarReagendamiento(citaId: string): void {
    const cita = this.citas().find((item) => item.id === citaId);
    if (!cita) {
      this.avisar('No se encontró la cita que deseas reagendar.', 'error');
      return;
    }

    this.cerrarCancelacion();
    this.citaReagendando.set(cita);
    this.fechaReagendar.set(this.fechaManana());
    this.franjas.set([]);
    this.franjaSeleccionada.set(null);
    this.mensaje.set('');
  }

  buscarFranjas(): void {
    const cita = this.citaReagendando();
    if (!cita || !this.fechaReagendar()) {
      return;
    }

    this.cargandoFranjas.set(true);
    this.franjaSeleccionada.set(null);
    this.citasService.obtenerFranjasDisponibles(cita.medicoId, this.fechaReagendar()).subscribe({
      next: (franjas) => {
        this.franjas.set(franjas);
        this.cargandoFranjas.set(false);
        if (!franjas.length) {
          this.avisar('No hay horarios disponibles para esa fecha. Prueba con otra.');
        } else {
          this.mensaje.set('');
        }
      },
      error: () => {
        this.cargandoFranjas.set(false);
        this.avisar('No fue posible consultar los horarios disponibles.', 'error');
      }
    });
  }

  confirmarReagendamiento(): void {
    const cita = this.citaReagendando();
    const franja = this.franjaSeleccionada();
    if (!cita || !franja) {
      this.avisar('Selecciona una fecha y un horario disponible.', 'error');
      return;
    }

    this.citasService.reagendar(cita.id, {
      fecha: this.fechaReagendar(),
      horaInicio: franja.horaInicio
    }).subscribe({
      next: () => {
        this.citaReagendando.set(null);
        this.avisar('La cita se reagendó correctamente.', 'exito');
        this.cargarCitas(false);
      },
      error: (err) => this.avisar(mensajeDeError(err, 'No fue posible reagendar la cita.'), 'error')
    });
  }

  cancelarReagendamiento(): void {
    this.citaReagendando.set(null);
    this.franjas.set([]);
    this.franjaSeleccionada.set(null);
  }

  private fechaManana(): string {
    return sumarDias(hoyLocal(), 1);
  }

  private avisar(texto: string, tipo: 'info' | 'error' | 'exito' = 'info'): void {
    this.mensaje.set(texto);
    this.mensajeEsError.set(tipo === 'error');
    this.mensajeEsExito.set(tipo === 'exito');
  }

  private cargarPolitica(): void {
    this.politicaService.obtener().subscribe({
      next: (politica) => this.horasAnticipacion.set(politica.horasAnticipacion),
      error: () => undefined // se conserva el último plazo conocido; el backend valida de todas formas
    });
  }

  private cargarCitas(limpiarMensaje = true): void {
    this.citasService.misCitas().subscribe({
      next: (citas) => {
        this.citas.set(ordenarRecientesPrimero(citas));
        if (limpiarMensaje) this.mensaje.set('');
      },
      error: (err) => this.avisar(mensajeDeError(err, 'No fue posible cargar tus citas en este momento.'), 'error')
    });
  }
}
