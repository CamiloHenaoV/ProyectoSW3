import { CitaListado } from '../models/cita.model';
import { COLUMNAS_JORNADA, ColumnaExportable } from './columnas-cita';
import { ContextoExportacion, ExportadorCitas } from './exportador-citas';

// Anchos de Helvetica (1/1000 del tamaño de letra) para los caracteres ASCII 32 a 126 (AFM de Adobe).
const ANCHOS_HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556,
  556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334,
  260, 334, 584
];

/** Caracteres fuera de Latin-1 que sí existen en WinAnsiEncoding. */
const WIN_ANSI_EXTRA: Record<string, number> = {
  '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97
};

function byteWinAnsi(caracter: string): number {
  const codigo = caracter.charCodeAt(0);
  if (codigo === 0x0a || codigo === 0x0d || (codigo >= 0x20 && codigo <= 0x7e) || (codigo >= 0xa0 && codigo <= 0xff)) return codigo;
  return WIN_ANSI_EXTRA[caracter] ?? 0x3f; // «?» si la fuente estándar no tiene el carácter
}

/** Ancho aproximado en puntos; las letras con tilde miden como su letra base. */
function anchoTexto(texto: string, tamano: number): number {
  let total = 0;
  for (const caracter of texto.normalize('NFD').replace(/[̀-ͯ]/g, '')) {
    const codigo = caracter.charCodeAt(0);
    total += codigo >= 32 && codigo <= 126 ? ANCHOS_HELVETICA[codigo - 32] : 556;
  }
  return (total * tamano) / 1000;
}

function recortar(texto: string, anchoMaximo: number, tamano: number): string {
  const limpio = (texto ?? '').replace(/\s+/g, ' ').trim();
  if (anchoTexto(limpio, tamano) <= anchoMaximo) return limpio;
  let corto = limpio;
  while (corto.length > 0 && anchoTexto(corto + '…', tamano) > anchoMaximo) corto = corto.slice(0, -1);
  return corto + '…';
}

/** Cadena literal de PDF: escapa \ ( ) y deja los bytes WinAnsi tal cual. */
function literal(texto: string): string {
  return '(' + texto.replace(/[\\()]/g, (c) => '\\' + c) + ')';
}

function bytesWinAnsi(texto: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i++) {
    const codigo = texto.charCodeAt(i);
    // El texto del documento ya llega con un carácter por byte; los demás se convierten aquí.
    bytes[i] = codigo <= 0xff ? codigo : byteWinAnsi(texto[i]);
  }
  return bytes;
}

const num = (n: number) => (Math.round(n * 100) / 100).toString();

// A4 horizontal, en puntos (1/72 de pulgada).
const ANCHO_PAGINA = 842;
const ALTO_PAGINA = 595;
const MARGEN = 36;
const TAMANO_TEXTO = 9;
const ALTO_FILA = 18;
const ALTO_ENCABEZADO = 20;
/** Peso relativo de cada columna de la jornada (N.º, Fecha, Hora inicio, Hora fin, Paciente, Cédula, Médico, Estado, Asistió). */
const PESOS_JORNADA = [0.45, 0.85, 0.8, 0.75, 2.2, 1.1, 2, 0.9, 0.8];

/**
 * CR-02: exporta la jornada a PDF para imprimirla, con las mismas columnas y datos que el CSV.
 * Genera un PDF 1.4 con las fuentes estándar Helvetica (no requiere incrustar fuentes ni librerías).
 */
export class PdfExportador implements ExportadorCitas {
  readonly id = 'pdf';
  readonly etiqueta = 'PDF (para imprimir)';
  readonly extension = 'pdf';
  readonly tipoMime = 'application/pdf';

  constructor(
    private readonly columnas: readonly ColumnaExportable[] = COLUMNAS_JORNADA,
    private readonly generadoEn: () => Date = () => new Date()
  ) {}

  generar(citas: readonly CitaListado[], contexto: ContextoExportacion): Uint8Array<ArrayBuffer> {
    const encabezados = this.columnas.map((c) => c.encabezado);
    const filas = citas.map((cita, i) => this.columnas.map((c) => c.valor(cita, i) ?? ''));
    const anchos = this.anchosColumnas();

    const inicioTabla = ALTO_PAGINA - MARGEN - 58;
    const filasPorPagina = Math.max(1, Math.floor((inicioTabla - ALTO_ENCABEZADO - MARGEN - 20) / ALTO_FILA));
    const paginas: string[][][] = [];
    for (let i = 0; i < Math.max(filas.length, 1); i += filasPorPagina) paginas.push(filas.slice(i, i + filasPorPagina));

    const contenidos = paginas.map((filasPagina, p) =>
      this.contenidoPagina(contexto, encabezados, filasPagina, anchos, inicioTabla, p + 1, paginas.length, filas.length)
    );
    return this.armarDocumento(contenidos, `Citas de ${contexto.medico} - ${contexto.fecha}`);
  }

  private anchosColumnas(): number[] {
    const disponible = ANCHO_PAGINA - 2 * MARGEN;
    const pesos = this.columnas.map((_, i) => PESOS_JORNADA[i] ?? 1);
    const suma = pesos.reduce((a, b) => a + b, 0);
    return pesos.map((p) => (p / suma) * disponible);
  }

  private contenidoPagina(
    contexto: ContextoExportacion,
    encabezados: string[],
    filas: string[][],
    anchos: number[],
    inicioTabla: number,
    pagina: number,
    totalPaginas: number,
    totalCitas: number
  ): string {
    const ops: string[] = [];
    const texto = (t: string, x: number, y: number, fuente: 'F1' | 'F2', tamano: number) =>
      ops.push(`BT /${fuente} ${tamano} Tf ${num(x)} ${num(y)} Td ${literal(t)} Tj ET`);

    // Título y datos de la jornada
    texto(recortar(`Citas de la jornada · ${contexto.medico}`, ANCHO_PAGINA - 2 * MARGEN, 15), MARGEN, ALTO_PAGINA - MARGEN - 14, 'F2', 15);
    const generado = this.generadoEn().toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
    texto(`Fecha: ${this.fechaLegible(contexto.fecha)}   ·   ${totalCitas} cita(s)   ·   Generado: ${generado}`, MARGEN, ALTO_PAGINA - MARGEN - 32, 'F1', 9);

    // Encabezado de la tabla
    let y = inicioTabla;
    ops.push(`0.91 0.93 0.96 rg ${num(MARGEN)} ${num(y - ALTO_ENCABEZADO)} ${num(ANCHO_PAGINA - 2 * MARGEN)} ${ALTO_ENCABEZADO} re f 0 g`);
    let x = MARGEN;
    encabezados.forEach((e, i) => {
      texto(recortar(e, anchos[i] - 8, TAMANO_TEXTO), x + 4, y - 13.5, 'F2', TAMANO_TEXTO);
      x += anchos[i];
    });
    y -= ALTO_ENCABEZADO;

    // Filas, con una línea fina entre ellas
    for (const fila of filas) {
      x = MARGEN;
      fila.forEach((valor, i) => {
        texto(recortar(valor, anchos[i] - 8, TAMANO_TEXTO), x + 4, y - 12.5, 'F1', TAMANO_TEXTO);
        x += anchos[i];
      });
      y -= ALTO_FILA;
      ops.push(`0.8 G 0.5 w ${num(MARGEN)} ${num(y)} m ${num(ANCHO_PAGINA - MARGEN)} ${num(y)} l S 0 G`);
    }
    if (filas.length === 0) {
      texto('No hay citas para esta jornada.', MARGEN + 4, y - 14, 'F1', TAMANO_TEXTO);
    }

    // Pie de página
    texto(`Piedrazul · Red de Servicios Médicos`, MARGEN, MARGEN - 12, 'F1', 8);
    const pie = `Página ${pagina} de ${totalPaginas}`;
    texto(pie, ANCHO_PAGINA - MARGEN - anchoTexto(pie, 8), MARGEN - 12, 'F1', 8);

    return ops.join('\n');
  }

  private fechaLegible(fechaIso: string): string {
    const [anio, mes, dia] = fechaIso.substring(0, 10).split('-');
    return dia && mes && anio ? `${dia}/${mes}/${anio}` : fechaIso;
  }

  /** Objetos: 1 catálogo, 2 páginas, 3 Helvetica, 4 Helvetica-Bold, 5 info y luego página + contenido. */
  private armarDocumento(contenidos: string[], titulo: string): Uint8Array<ArrayBuffer> {
    const objetos: string[] = [];
    const idsPaginas = contenidos.map((_, i) => 6 + i * 2);
    objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objetos[2] = `<< /Type /Pages /Kids [${idsPaginas.map((id) => `${id} 0 R`).join(' ')}] /Count ${contenidos.length} >>`;
    objetos[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objetos[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    objetos[5] = `<< /Title ${literal(titulo)} /Producer (Piedrazul) >>`;
    contenidos.forEach((contenido, i) => {
      const idPagina = 6 + i * 2;
      const flujo = this.aWinAnsi(contenido);
      objetos[idPagina] =
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO_PAGINA} ${ALTO_PAGINA}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${idPagina + 1} 0 R >>`;
      objetos[idPagina + 1] = `<< /Length ${flujo.length} >>\nstream\n${flujo}\nendstream`;
    });

    // Todo el documento usa un carácter por byte, así que la longitud del texto es la de los bytes.
    let pdf = '%PDF-1.4\n%âãÏÓ\n';
    const posiciones: number[] = [];
    for (let id = 1; id < objetos.length; id++) {
      posiciones[id] = pdf.length;
      pdf += `${id} 0 obj\n${id === 5 ? this.aWinAnsi(objetos[id]) : objetos[id]}\nendobj\n`;
    }
    const inicioXref = pdf.length;
    pdf += `xref\n0 ${objetos.length}\n0000000000 65535 f \n`;
    for (let id = 1; id < objetos.length; id++) pdf += `${String(posiciones[id]).padStart(10, '0')} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objetos.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
    return bytesWinAnsi(pdf);
  }

  /** Convierte el texto a «un carácter por byte» en WinAnsi antes de medir longitudes. */
  private aWinAnsi(texto: string): string {
    let resultado = '';
    for (const caracter of texto) resultado += String.fromCharCode(byteWinAnsi(caracter));
    return resultado;
  }
}
