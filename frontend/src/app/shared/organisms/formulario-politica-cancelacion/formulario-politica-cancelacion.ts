import { Component, computed, effect, input, output, signal } from '@angular/core';
import { Button } from '../../atoms/button/button';
import { InputField } from '../../atoms/input-field/input-field';
import {
  HORAS_ANTICIPACION_MAXIMAS,
  HORAS_ANTICIPACION_MINIMAS,
  describirPlazo,
  validarHorasAnticipacion
} from '../../../core/utils/cancelacion';

/** CR-01: el administrador define con cuántas horas de anticipación se puede cancelar una cita. */
@Component({
  selector: 'app-formulario-politica-cancelacion',
  imports: [InputField, Button],
  templateUrl: './formulario-politica-cancelacion.html',
  styleUrl: './formulario-politica-cancelacion.scss'
})
export class FormularioPoliticaCancelacion {
  horasActuales = input.required<number>();
  guardando = input(false);

  guardar = output<number>();

  readonly minimo = HORAS_ANTICIPACION_MINIMAS;
  readonly maximo = HORAS_ANTICIPACION_MAXIMAS;
  valor = signal('');
  tocado = signal(false);

  error = computed(() => (this.tocado() ? validarHorasAnticipacion(this.valor()) : ''));
  vigente = computed(() => describirPlazo(this.horasActuales()));
  sinCambios = computed(() => Number(this.valor()) === this.horasActuales());

  constructor() {
    // Cuando llega (o cambia) el plazo guardado, el campo lo muestra.
    effect(() => {
      this.valor.set(String(this.horasActuales()));
      this.tocado.set(false);
    });
  }

  enviar(): void {
    this.tocado.set(true);
    if (validarHorasAnticipacion(this.valor()) || this.sinCambios()) {
      return;
    }
    this.guardar.emit(Number(this.valor()));
  }
}
