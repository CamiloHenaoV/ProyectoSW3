import { crc32, crearZip } from './zip';
import { leerZip } from './zip.testing';

describe('ZIP mínimo (CR-02)', () => {
  it('calcula el CRC-32 estándar', () => {
    expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('guarda los archivos y un directorio central válido', () => {
    const zip = crearZip([
      { nombre: 'a.txt', contenido: new TextEncoder().encode('hola') },
      { nombre: 'carpeta/b.xml', contenido: new TextEncoder().encode('<x/>') }
    ]);
    const vista = new DataView(zip.buffer);

    // Fin del directorio central: últimos 22 bytes.
    const fin = zip.length - 22;
    expect(vista.getUint32(fin, true)).toBe(0x06054b50);
    expect(vista.getUint16(fin + 10, true)).toBe(2);
    const inicioCentral = vista.getUint32(fin + 16, true);
    expect(vista.getUint32(inicioCentral, true)).toBe(0x02014b50);

    const archivos = leerZip(zip);
    expect([...archivos.keys()]).toEqual(['a.txt', 'carpeta/b.xml']);
    expect(new TextDecoder().decode(archivos.get('a.txt'))).toBe('hola');
  });
});
