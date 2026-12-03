import { CitaListado } from '../models/cita.model';
import {
  cumplePlazoCancelacion,
  describirPlazo,
  horasParaLaCita,
  mensajeErrorJustificacion,
  mensajePlazoCancelacion,
  puedeCancelarCita,
  validarHorasAnticipacion,
  validarJustificacion
} from './cancelacion';

// Reloj de referencia: 2026-03-10 15:00 UTC = 2026-03-10 10:00 en Colombia (UTC-5).
const AHORA = new Date('2026-03-10T15:00:00Z');

function cita(fecha: string, horaInicio: string, estado = 'Agendada'): CitaListado {
  return {
    id: 'c1',
    medicoId: 'm1',
    nombreMedico: 'Dra. Ana Restrepo',
    fecha,
    horaInicio,
    horaFin: '11:00:00',
    estado,
    pacienteId: 'p1'
  };
}

describe('plazo de cancelación con el valor por defecto (48 h)', () => {
  it('permite cancelar exactamente a 48 horas', () => {
    const c = cita('2026-03-12T00:00:00', '10:00:00');
    expect(horasParaLaCita(c, AHORA)).toBe(48);
    expect(cumplePlazoCancelacion(c, 48, AHORA)).toBe(true);
  });

  it('rechaza un minuto antes del límite y permite un minuto después', () => {
    expect(cumplePlazoCancelacion(cita('2026-03-12T00:00:00', '09:59:00'), 48, AHORA)).toBe(false);
    expect(cumplePlazoCancelacion(cita('2026-03-12T00:00:00', '10:01:00'), 48, AHORA)).toBe(true);
  });

  it('calcula el plazo en hora de Colombia y no en UTC', () => {
    expect(cumplePlazoCancelacion(cita('2026-03-12T00:00:00', '12:00:00'), 48, AHORA)).toBe(true);
  });

  it('acepta la fecha con o sin hora y con sufijo de zona', () => {
    expect(cumplePlazoCancelacion(cita('2026-03-20', '08:00:00'), 48, AHORA)).toBe(true);
    expect(cumplePlazoCancelacion(cita('2026-03-20T00:00:00Z', '08:00:00'), 48, AHORA)).toBe(true);
  });

  it('solo se pueden cancelar citas agendadas', () => {
    const lejana = ['2026-03-20T00:00:00', '08:00:00'] as const;
    expect(puedeCancelarCita(cita(...lejana), 48, AHORA)).toBe(true);
    expect(puedeCancelarCita(cita(...lejana, 'Cancelada'), 48, AHORA)).toBe(false);
    expect(puedeCancelarCita(cita(...lejana, 'Atendida'), 48, AHORA)).toBe(false);
  });
});

describe('plazo de cancelación configurable (CR-01)', () => {
  // La misma cita (26 h antes) cambia de resultado según el plazo que defina el administrador.
  const aVeintiseisHoras = cita('2026-03-11T00:00:00', '12:00:00');

  it.each([
    [1, true],
    [24, true],
    [26, true],
    [27, false],
    [48, false],
    [72, false]
  ])('con un plazo de %i horas, una cita a 26 h se puede cancelar: %s', (horas, esperado) => {
    expect(cumplePlazoCancelacion(aVeintiseisHoras, horas, AHORA)).toBe(esperado);
  });

  it('describe el plazo vigente en horas y días', () => {
    expect(describirPlazo(1)).toBe('1 hora');
    expect(describirPlazo(12)).toBe('12 horas');
    expect(describirPlazo(24)).toBe('24 horas (1 día)');
    expect(describirPlazo(72)).toBe('72 horas (3 días)');
    expect(mensajePlazoCancelacion(48)).toBe('Solo puedes cancelar una cita con al menos 48 horas (2 días) de anticipación.');
  });

  it('valida el plazo que escribe el administrador', () => {
    expect(validarHorasAnticipacion('24')).toBe('');
    expect(validarHorasAnticipacion(720)).toBe('');
    expect(validarHorasAnticipacion('0')).toContain('entre 1 y 720');
    expect(validarHorasAnticipacion('721')).toContain('entre 1 y 720');
    expect(validarHorasAnticipacion('12.5')).toContain('entero');
    expect(validarHorasAnticipacion('')).toContain('entero');
  });
});

describe('justificación de la cancelación elegida de una lista (CR-01)', () => {
  it('exige elegir una opción de la lista', () => {
    expect(validarJustificacion('', '')).toBe('sin-categoria');
    expect(validarJustificacion('Vacaciones', '')).toBe('sin-categoria');
    expect(mensajeErrorJustificacion('sin-categoria')).toContain('Elige');
  });

  it('Viaje, Salud y Trabajo no necesitan texto', () => {
    expect(validarJustificacion('Viaje', '')).toBeNull();
    expect(validarJustificacion('Salud', '')).toBeNull();
    expect(validarJustificacion('Trabajo', '   ')).toBeNull();
  });

  it('«Otro» exige escribir el motivo, de máximo 500 caracteres', () => {
    expect(validarJustificacion('Otro', '   ')).toBe('vacio');
    expect(mensajeErrorJustificacion('vacio')).toContain('Otro');
    expect(validarJustificacion('Otro', `  ${'a'.repeat(500)}  `)).toBeNull();
    expect(validarJustificacion('Otro', 'a'.repeat(501))).toBe('muy-largo');
    expect(mensajeErrorJustificacion('muy-largo')).toContain('500');
    expect(mensajeErrorJustificacion(null)).toBe('');
  });
});
