import { CitaListado } from '../models/cita.model';
import { COLUMNAS_JORNADA, ColumnaExportable } from './columnas-cita';
import { ContextoExportacion, ExportadorCitas } from './exportador-citas';
import { crearZip } from './zip';

/** Quita los caracteres que XML 1.0 no permite y escapa los reservados. */
function textoXml(valor: string): string {
  return (valor ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** A, B, …, Z, AA… */
function letraColumna(indice: number): string {
  let n = indice + 1;
  let letras = '';
  while (n > 0) {
    const resto = (n - 1) % 26;
    letras = String.fromCharCode(65 + resto) + letras;
    n = Math.floor((n - 1) / 26);
  }
  return letras;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/**
 * CR-02: exporta la jornada a Excel (.xlsx, Office Open XML) con las mismas columnas y datos que el CSV.
 * Es una estrategia más de ExportadorCitas: la pantalla y el servicio de exportación no cambian.
 * Las celdas se guardan como texto (inlineStr) para que Excel no altere cédulas ni horas.
 */
export class XlsxExportador implements ExportadorCitas {
  readonly id = 'xlsx';
  readonly etiqueta = 'Excel (.xlsx)';
  readonly extension = 'xlsx';
  readonly tipoMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  constructor(private readonly columnas: readonly ColumnaExportable[] = COLUMNAS_JORNADA) {}

  generar(citas: readonly CitaListado[], contexto: ContextoExportacion): Uint8Array<ArrayBuffer> {
    const filas = [
      this.columnas.map((c) => c.encabezado),
      ...citas.map((cita, i) => this.columnas.map((c) => c.valor(cita, i) ?? ''))
    ];
    const codificador = new TextEncoder();
    const archivo = (nombre: string, xml: string) => ({ nombre, contenido: codificador.encode(xml) });

    return crearZip([
      archivo('[Content_Types].xml', this.tiposDeContenido()),
      archivo('_rels/.rels', this.relacionesRaiz()),
      archivo('docProps/core.xml', this.propiedades(contexto)),
      archivo('xl/workbook.xml', this.libro()),
      archivo('xl/_rels/workbook.xml.rels', this.relacionesLibro()),
      archivo('xl/styles.xml', this.estilos()),
      archivo('xl/worksheets/sheet1.xml', this.hoja(filas))
    ]);
  }

  private hoja(filas: string[][]): string {
    const anchos = this.columnas.map((_, c) =>
      Math.min(60, Math.max(8, ...filas.map((fila) => (fila[c] ?? '').length + 2)))
    );
    const columnasXml = anchos
      .map((ancho, i) => `<col min="${i + 1}" max="${i + 1}" width="${ancho}" customWidth="1"/>`)
      .join('');
    const filasXml = filas
      .map((fila, r) => {
        const celdas = fila
          .map((valor, c) => {
            const ref = `${letraColumna(c)}${r + 1}`;
            const estilo = r === 0 ? ' s="1"' : '';
            return `<c r="${ref}" t="inlineStr"${estilo}><is><t xml:space="preserve">${textoXml(valor)}</t></is></c>`;
          })
          .join('');
        return `<row r="${r + 1}">${celdas}</row>`;
      })
      .join('');
    const ultima = `${letraColumna(this.columnas.length - 1)}${filas.length}`;
    return (
      XML +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      `<dimension ref="A1:${ultima}"/>` +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      `<cols>${columnasXml}</cols>` +
      `<sheetData>${filasXml}</sheetData>` +
      `<autoFilter ref="A1:${ultima}"/>` +
      '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
      '</worksheet>'
    );
  }

  private tiposDeContenido(): string {
    return (
      XML +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '</Types>'
    );
  }

  private relacionesRaiz(): string {
    return (
      XML +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '</Relationships>'
    );
  }

  private propiedades(contexto: ContextoExportacion): string {
    return (
      XML +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      `<dc:title>${textoXml(`Citas de ${contexto.medico} - ${contexto.fecha}`)}</dc:title>` +
      '<dc:creator>Piedrazul</dc:creator>' +
      '</cp:coreProperties>'
    );
  }

  private libro(): string {
    return (
      XML +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="Citas" sheetId="1" r:id="rId1"/></sheets>' +
      '</workbook>'
    );
  }

  private relacionesLibro(): string {
    return (
      XML +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>'
    );
  }

  private estilos(): string {
    // Estilo 0: normal. Estilo 1: encabezado en negrilla con fondo gris claro.
    return (
      XML +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF4"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
    );
  }
}
