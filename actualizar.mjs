// Cifra los movimientos de la planilla y los guarda en datos.json.
// Uso: node actualizar.mjs hoja.json
//   hoja.json = la respuesta de readCells de la hoja "Movimientos" (rango A8:I5000 o más),
//   tal como la devuelve el conector Claude Docs (con o sin "value").
// Solo usa la llave PÚBLICA de llave.json: no necesita ni conoce la contraseña.
// Si los movimientos no cambiaron desde la última vez, no escribe nada.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { webcrypto as crypto, createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const entrada = process.argv[2];
if (!entrada) { console.error('Falta el archivo con la hoja. Uso: node actualizar.mjs hoja.json'); process.exit(1); }

let resp = JSON.parse(readFileSync(entrada, 'utf8'));
if (resp.value) resp = resp.value;
const filas = resp.rows;
if (!filas || typeof filas !== 'object') { console.error('No encontré "rows" en ' + entrada); process.exit(1); }

const plano = (v) => (v && typeof v === 'object' ? (v.date ?? v.dateTime ?? v.time ?? v.number ?? v.value ?? null) : v);
const nums = Object.keys(filas).map(Number).sort((a, b) => a - b);
const cab = nums.find((n) => Array.isArray(filas[n]) && filas[n][0] === 'Fecha');
if (cab == null) { console.error('No encontré la fila de títulos (Fecha, Hora, Tipo…).'); process.exit(1); }
const titulos = filas[cab];
const col = (nombre) => {
  const i = titulos.indexOf(nombre);
  if (i < 0) { console.error('Falta la columna "' + nombre + '"'); process.exit(1); }
  return i;
};
const C = {
  Fecha: col('Fecha'), Hora: col('Hora'), Tipo: col('Tipo'), Descripcion: col('Descripción'), Monto: col('Monto'),
  Donde: col('De dónde viene / a dónde va'), Categoria: col('Categoría'), Medio: col('Medio'), Notas: col('Notas'),
};

const aFecha = (v) => {
  v = plano(v);
  if (v == null || v === '') return null;
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + v * 86400000).toISOString().slice(0, 10);
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const aNumero = (v) => {
  v = plano(v);
  if (typeof v === 'number') return v;
  if (v == null) return null;
  const s = String(v).replace(/[^0-9,-]/g, '').replace(',', '.');
  return s === '' ? null : Number(s);
};
const texto = (v) => { v = plano(v); return v == null ? '' : String(v); };

const movimientos = [];
for (const n of nums) {
  if (n <= cab) continue;
  const f = filas[n];
  if (!Array.isArray(f)) continue;
  const Fecha = aFecha(f[C.Fecha]);
  const Monto = aNumero(f[C.Monto]);
  if (!Fecha || Monto == null) continue;
  const Tipo = texto(f[C.Tipo]);
  if (Tipo !== 'Ingreso' && Tipo !== 'Gasto') continue;
  movimientos.push({
    n: movimientos.length + 1,
    Fecha,
    Hora: texto(f[C.Hora]).slice(0, 5),
    Tipo,
    Descripcion: texto(f[C.Descripcion]),
    Monto,
    Donde: texto(f[C.Donde]),
    Categoria: texto(f[C.Categoria]),
    Medio: texto(f[C.Medio]),
    Notas: texto(f[C.Notas]),
  });
}

const huella = createHash('sha256').update(JSON.stringify(movimientos)).digest('hex');
const rutaDatos = join(aqui, 'datos.json');
if (existsSync(rutaDatos)) {
  const viejo = JSON.parse(readFileSync(rutaDatos, 'utf8'));
  if (viejo.huella === huella) { console.log('SIN CAMBIOS: ' + movimientos.length + ' movimientos, igual que antes.'); process.exit(0); }
}

const llave = JSON.parse(readFileSync(join(aqui, 'llave.json'), 'utf8'));
const b64 = (buf) => Buffer.from(buf).toString('base64');
const publica = await crypto.subtle.importKey('spki', Buffer.from(llave.publica, 'base64'), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
const aesCrudo = crypto.getRandomValues(new Uint8Array(32));
const aes = await crypto.subtle.importKey('raw', aesCrudo, 'AES-GCM', false, ['encrypt']);
const iv = crypto.getRandomValues(new Uint8Array(12));
const plain = Buffer.from(JSON.stringify({ generado: new Date().toISOString(), movimientos }), 'utf8');
const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, plain);
const llaveCifrada = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, publica, aesCrudo);

writeFileSync(rutaDatos, JSON.stringify({ v: 1, huella, llave: b64(llaveCifrada), iv: b64(iv), datos: b64(cifrado) }) + '\n');
console.log('ACTUALIZADO: ' + movimientos.length + ' movimientos cifrados en datos.json.');
