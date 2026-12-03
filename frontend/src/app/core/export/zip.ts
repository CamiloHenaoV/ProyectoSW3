/**
 * ZIP mínimo sin compresión (método «store»), suficiente para armar un .xlsx en el navegador
 * sin dependencias externas. Formato: PKWARE APPNOTE 6.3 (cabeceras locales, directorio central y fin).
 */
export interface ArchivoZip {
  nombre: string;
  contenido: Uint8Array;
}

const TABLA_CRC = (() => {
  const tabla = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabla[n] = c >>> 0;
  }
  return tabla;
})();

export function crc32(datos: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of datos) crc = TABLA_CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// Fecha fija 01/01/2026 00:00 en formato MS-DOS: el archivo es reproducible.
const HORA_DOS = 0;
const FECHA_DOS = ((2026 - 1980) << 9) | (1 << 5) | 1;

export function crearZip(archivos: readonly ArchivoZip[]): Uint8Array<ArrayBuffer> {
  const codificador = new TextEncoder();
  const locales: Uint8Array[] = [];
  const centrales: Uint8Array[] = [];
  let desplazamiento = 0;

  for (const archivo of archivos) {
    const nombre = codificador.encode(archivo.nombre);
    const datos = archivo.contenido;
    const crc = crc32(datos);

    const local = new Uint8Array(30 + nombre.length + datos.length);
    const vl = new DataView(local.buffer);
    vl.setUint32(0, 0x04034b50, true); // firma de cabecera local
    vl.setUint16(4, 20, true); // versión necesaria
    vl.setUint16(6, 0x0800, true); // nombres en UTF-8
    vl.setUint16(8, 0, true); // método: store
    vl.setUint16(10, HORA_DOS, true);
    vl.setUint16(12, FECHA_DOS, true);
    vl.setUint32(14, crc, true);
    vl.setUint32(18, datos.length, true);
    vl.setUint32(22, datos.length, true);
    vl.setUint16(26, nombre.length, true);
    vl.setUint16(28, 0, true);
    local.set(nombre, 30);
    local.set(datos, 30 + nombre.length);

    const central = new Uint8Array(46 + nombre.length);
    const vc = new DataView(central.buffer);
    vc.setUint32(0, 0x02014b50, true); // firma del directorio central
    vc.setUint16(4, 20, true);
    vc.setUint16(6, 20, true);
    vc.setUint16(8, 0x0800, true);
    vc.setUint16(10, 0, true);
    vc.setUint16(12, HORA_DOS, true);
    vc.setUint16(14, FECHA_DOS, true);
    vc.setUint32(16, crc, true);
    vc.setUint32(20, datos.length, true);
    vc.setUint32(24, datos.length, true);
    vc.setUint16(28, nombre.length, true);
    vc.setUint32(42, desplazamiento, true); // dónde empieza la cabecera local
    central.set(nombre, 46);

    locales.push(local);
    centrales.push(central);
    desplazamiento += local.length;
  }

  const tamanoCentral = centrales.reduce((total, c) => total + c.length, 0);
  const fin = new Uint8Array(22);
  const vf = new DataView(fin.buffer);
  vf.setUint32(0, 0x06054b50, true); // fin del directorio central
  vf.setUint16(8, archivos.length, true);
  vf.setUint16(10, archivos.length, true);
  vf.setUint32(12, tamanoCentral, true);
  vf.setUint32(16, desplazamiento, true);

  const partes = [...locales, ...centrales, fin];
  const resultado = new Uint8Array(partes.reduce((total, p) => total + p.length, 0));
  let posicion = 0;
  for (const parte of partes) {
    resultado.set(parte, posicion);
    posicion += parte.length;
  }
  return resultado;
}
