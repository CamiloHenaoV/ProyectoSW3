import { CitaListado } from '../models/cita.model';
import { COLUMNAS_JORNADA } from './columnas-cita';
import { PdfExportador } from './pdf-exportador';

const cita = (i: number, parcial: Partial<CitaListado> = {}): CitaListado => ({
  id: String(i),
  medicoId: 'm1',
  nombreMedico: 'Dra. Ana Restrepo',
  fecha: '2026-11-03T00:00:00',
  horaInicio: '08:00:00',
  horaFin: '08:30:00',
  estado: 'Agendada',
  pacienteId: 'p1',
  pacienteNombre: 'Juan Pérez',
  pacienteDocumento: '10612345',
  ...parcial
});
const contexto = { medico: 'Dra. Ana Restrepo', fecha: '2026-11-03' };
const exportador = new PdfExportador(undefined, () => new Date('2026-11-02T20:00:00Z'));

/** Bytes WinAnsi a texto (un carácter por byte). */
const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');

describe('PdfExportador (CR-02)', () => {
  it('genera un PDF bien formado: cabecera, tabla xref con posiciones exactas y fin', () => {
    const pdf = latin1(exportador.generar([cita(1)], contexto));

    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);

    const inicioXref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.substring(inicioXref, inicioXref + 4)).toBe('xref');
    const entradas = [...pdf.substring(inicioXref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    entradas.forEach((posicion, i) => expect(pdf.substring(posicion).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });

  it('declara la longitud real de cada flujo de contenido', () => {
    const pdf = latin1(exportador.generar([cita(1)], contexto));
    for (const m of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
      const inicio = m.index! + m[0].length;
      expect(pdf.substring(inicio + Number(m[1]), inicio + Number(m[1]) + 10)).toBe('\nendstream');
    }
  });

  it('trae las mismas columnas y los mismos datos que el CSV, con tildes en WinAnsi', () => {
    const pdf = latin1(exportador.generar([cita(1)], contexto));

    for (const columna of COLUMNAS_JORNADA) expect(pdf).toContain(`(${columna.encabezado})`);
    for (const dato of ['(1)', '(03/11/2026)', '(08:00)', '(08:30)', '(Juan Pérez)', '(10612345)', '(Dra. Ana Restrepo)', '(Agendada)']) {
      expect(pdf).toContain(dato);
    }
    expect(pdf).toContain('/Encoding /WinAnsiEncoding');
  });

  it('escapa paréntesis y barras para no romper el PDF', () => {
    const pdf = latin1(exportador.generar([cita(1, { pacienteNombre: 'Pérez (hijo) \\ 2' })], contexto));
    expect(pdf).toContain('(Pérez \\(hijo\\) \\\\ 2)');
  });

  it('reparte muchas citas en varias páginas numeradas y repite el encabezado', () => {
    const muchas = Array.from({ length: 60 }, (_, i) => cita(i + 1));
    const pdf = latin1(exportador.generar(muchas, contexto));

    const total = Number(/\/Count (\d+)/.exec(pdf)![1]);
    expect(total).toBeGreaterThan(1);
    expect(pdf).toContain(`(Página 1 de ${total})`);
    expect(pdf).toContain(`(Página ${total} de ${total})`);
    expect(pdf.match(/\(Hora inicio\)/g)).toHaveLength(total);
    expect(pdf).toContain('(60)');
  });

  it('recorta los textos que no caben en la columna', () => {
    const pdf = latin1(exportador.generar([cita(1, { pacienteNombre: 'Nombre '.repeat(30) })], contexto));
    expect(pdf).toMatch(/\(Nombre [^)]*…?\x85\)/);
  });

  it('indica cuando la jornada no tiene citas', () => {
    expect(latin1(exportador.generar([], contexto))).toContain('(No hay citas para esta jornada.)');
  });
});
