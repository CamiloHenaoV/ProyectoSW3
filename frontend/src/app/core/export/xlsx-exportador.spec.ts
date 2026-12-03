import { CitaListado } from '../models/cita.model';
import { CsvExportador } from './csv-exportador';
import { XlsxExportador } from './xlsx-exportador';
import { leerZip } from './zip.testing';

const cita = (parcial: Partial<CitaListado>): CitaListado => ({
  id: '1',
  medicoId: 'm1',
  nombreMedico: 'Dra. Ana Restrepo',
  fecha: '2026-11-03T00:00:00',
  horaInicio: '08:00:00',
  horaFin: '08:30:00',
  estado: 'Agendada',
  pacienteId: 'p1',
  pacienteNombre: 'Juan Pérez',
  pacienteDocumento: '0010612345',
  ...parcial
});
const contexto = { medico: 'Dra. Ana Restrepo', fecha: '2026-11-03' };
const citas = [
  cita({}),
  cita({ id: '2', horaInicio: '08:30:00', horaFin: '09:00:00', pacienteNombre: 'Ana <María> & "Co"', pacienteDocumento: null })
];

/** Valores de las celdas de cada fila, en orden. */
function filasDeLaHoja(xml: string): string[][] {
  return [...xml.matchAll(/<row [^>]*>(.*?)<\/row>/g)].map((fila) =>
    [...fila[1].matchAll(/<t xml:space="preserve">(.*?)<\/t>/g)].map((t) =>
      t[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    )
  );
}

describe('XlsxExportador (CR-02)', () => {
  const exportador = new XlsxExportador();
  const archivos = leerZip(exportador.generar(citas, contexto));
  const texto = (nombre: string) => new TextDecoder().decode(archivos.get(nombre));

  it('es un paquete .xlsx con las partes mínimas de Office Open XML', () => {
    expect([...archivos.keys()]).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/core.xml',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/worksheets/sheet1.xml'
    ]);
    expect(exportador.extension).toBe('xlsx');
    expect(texto('xl/workbook.xml')).toContain('<sheet name="Citas"');
  });

  it('trae las mismas columnas y los mismos datos que el CSV', () => {
    const csv = new CsvExportador({ id: 'csv', etiqueta: 'CSV', separador: '\t', incluirBom: false })
      .generar(citas, contexto)
      .toString()
      .replace(/\r\n$/, '')
      .split('\r\n')
      .map((linea) => linea.split('\t').map((c) => c.replace(/^"|"$/g, '').replace(/""/g, '"')));

    expect(filasDeLaHoja(texto('xl/worksheets/sheet1.xml'))).toEqual(csv);
  });

  it('guarda la cédula como texto (conserva los ceros a la izquierda) y escapa el XML', () => {
    const hoja = texto('xl/worksheets/sheet1.xml');
    expect(hoja).toContain('<t xml:space="preserve">0010612345</t>');
    expect(hoja).toContain('Ana &lt;María&gt; &amp; &quot;Co&quot;');
    expect(hoja).not.toContain('<f>'); // nunca hay fórmulas
  });

  it('pone el encabezado en negrilla y lo deja fijo al desplazarse', () => {
    const hoja = texto('xl/worksheets/sheet1.xml');
    expect(hoja).toMatch(/<row r="1"><c r="A1" t="inlineStr" s="1">/);
    expect(hoja).toContain('state="frozen"');
    expect(hoja).toContain('<dimension ref="A1:I3"/>');
  });

  it('genera solo el encabezado si no hay citas', () => {
    const vacio = leerZip(exportador.generar([], contexto));
    const filas = filasDeLaHoja(new TextDecoder().decode(vacio.get('xl/worksheets/sheet1.xml')));
    expect(filas).toHaveLength(1);
    expect(filas[0][0]).toBe('N.º');
  });
});
