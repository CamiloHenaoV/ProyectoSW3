// Ayuda solo para pruebas: lee un ZIP sin compresión.
/** Lee un ZIP sin compresión recorriendo las cabeceras locales. */
export function leerZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const archivos = new Map<string, Uint8Array>();
  let p = 0;
  while (vista.getUint32(p, true) === 0x04034b50) {
    const tamano = vista.getUint32(p + 18, true);
    const largoNombre = vista.getUint16(p + 26, true);
    const largoExtra = vista.getUint16(p + 28, true);
    const nombre = new TextDecoder().decode(bytes.subarray(p + 30, p + 30 + largoNombre));
    const inicio = p + 30 + largoNombre + largoExtra;
    archivos.set(nombre, bytes.subarray(inicio, inicio + tamano));
    p = inicio + tamano;
  }
  return archivos;
}
