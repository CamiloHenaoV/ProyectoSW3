import { CitaListado } from '../models/cita.model';

/**
 * RF6 + CR-01. El plazo ya no está quemado: lo define el administrador y llega del backend.
 * Fecha y hora de la cita son la hora de pared de Colombia (UTC-5, sin horario de verano).
 */
export const HORAS_ANTICIPACION_POR_DEFECTO = 48;
export const HORAS_ANTICIPACION_MINIMAS = 1;
export const HORAS_ANTICIPACION_MAXIMAS = 720;
export const LONGITUD_MAXIMA_MOTIVO = 500;

/** CR-01: la justificación se elige de esta lista (los valores coinciden con el backend). */
export type CategoriaCancelacion = 'Viaje' | 'Salud' | 'Trabajo' | 'Otro';
export const CATEGORIAS_CANCELACION: readonly { value: CategoriaCancelacion; label: string }[] = [
  { value: 'Viaje', label: 'Viaje' },
  { value: 'Salud', label: 'Salud' },
  { value: 'Trabajo', label: 'Trabajo' },
  { value: 'Otro', label: 'Otro (escribe el motivo)' }
];

const MS_POR_HORA = 3_600_000;
const DESFASE_COLOMBIA_MS = -5 * MS_POR_HORA;

type CitaConInicio = Pick<CitaListado, 'fecha' | 'horaInicio'>;

/** «48 horas (2 días)», «12 horas», «1 hora». Igual que en el backend. */
export function describirPlazo(horas: number): string {
  let texto = horas === 1 ? '1 hora' : `${horas} horas`;
  if (horas >= 24 && horas % 24 === 0) {
    const dias = horas / 24;
    texto += dias === 1 ? ' (1 día)' : ` (${dias} días)`;
  }
  return texto;
}

export function mensajePlazoCancelacion(horas: number): string {
  return `Solo puedes cancelar una cita con al menos ${describirPlazo(horas)} de anticipación.`;
}

/**Inicio de la cita como hora de pared de Colombia*/
function inicioCitaMs(cita: CitaConInicio): number {
  const [anio, mes, dia] = cita.fecha.substring(0, 10).split('-').map(Number);
  const [hora = 0, minuto = 0] = cita.horaInicio.split(':').map(Number);
  return Date.UTC(anio, (mes ?? 1) - 1, dia ?? 1, hora, minuto);
}

/**El instante actual expresado como hora de pared de Colombia*/
function ahoraColombiaMs(ahora: Date): number {
  return ahora.getTime() + DESFASE_COLOMBIA_MS;
}

export function horasParaLaCita(cita: CitaConInicio, ahora: Date = new Date()): number {
  return (inicioCitaMs(cita) - ahoraColombiaMs(ahora)) / MS_POR_HORA;
}

/** True si faltan al menos las horas configuradas para la cita. */
export function cumplePlazoCancelacion(
  cita: CitaConInicio,
  horasAnticipacion: number = HORAS_ANTICIPACION_POR_DEFECTO,
  ahora: Date = new Date()
): boolean {
  return horasParaLaCita(cita, ahora) >= horasAnticipacion;
}

/** Una cita puede cancelarla el paciente si sigue agendada y cumple el plazo vigente. */
export function puedeCancelarCita(
  cita: CitaListado,
  horasAnticipacion: number = HORAS_ANTICIPACION_POR_DEFECTO,
  ahora: Date = new Date()
): boolean {
  return cita.estado === 'Agendada' && cumplePlazoCancelacion(cita, horasAnticipacion, ahora);
}

export type ErrorJustificacion = 'sin-categoria' | 'vacio' | 'muy-largo' | null;

/** La categoría es obligatoria; si es «Otro», el motivo escrito también (máximo 500 caracteres). */
export function validarJustificacion(categoria: string, motivo: string): ErrorJustificacion {
  if (!CATEGORIAS_CANCELACION.some((c) => c.value === categoria)) return 'sin-categoria';
  if (categoria !== 'Otro') return null;
  const limpio = motivo.trim();
  if (!limpio) return 'vacio';
  if (limpio.length > LONGITUD_MAXIMA_MOTIVO) return 'muy-largo';
  return null;
}

export function mensajeErrorJustificacion(error: ErrorJustificacion): string {
  switch (error) {
    case 'sin-categoria':
      return 'Elige la justificación de la cancelación.';
    case 'vacio':
      return 'Si eliges «Otro», escribe el motivo.';
    case 'muy-largo':
      return `El motivo no puede superar ${LONGITUD_MAXIMA_MOTIVO} caracteres.`;
    default:
      return '';
  }
}

/** Valida el plazo que escribe el administrador. */
export function validarHorasAnticipacion(valor: string | number): string {
  const horas = Number(valor);
  if (!Number.isInteger(horas) || horas < HORAS_ANTICIPACION_MINIMAS || horas > HORAS_ANTICIPACION_MAXIMAS) {
    return `Escribe un número entero de horas entre ${HORAS_ANTICIPACION_MINIMAS} y ${HORAS_ANTICIPACION_MAXIMAS}.`;
  }
  return '';
}
