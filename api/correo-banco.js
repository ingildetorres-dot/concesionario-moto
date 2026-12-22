// ===== Conty Concesionarios · lector de avisos del banco (igual que Conty Pagos) =====
// El Worker de Cloudflare recibe el correo reenviado desde Gmail y lo manda aquí.
// Variables en Vercel: CORREO_SECRET (la misma del Worker), FIREBASE_SERVICE_ACCOUNT.
// Opcional: CORREO_BUZON (ej. cconse-abc123) para aceptar solo esa dirección.
const crypto = require('crypto');
const { db } = require('./_lib');

const CONFIABLES = ['mx.cloudflare.net'];
const BANCOS = [
  { banco: 'Nequi', bases: ['nequi.com.co'] },
  { banco: 'Bancolombia', bases: ['notificacionesbancolombia.com', 'bancolombia.com.co', 'bancolombia.com'] },
  { banco: 'Daviplata', bases: ['daviplata.com', 'davivienda.com'] }
];
const coincide = (d, b) => d === b || d.endsWith('.' + b);

/* ---------- Leer el correo (MIME) ---------- */
const latin1ABytes = s => Buffer.from(s, 'latin1');
function decodificar(bytes, cs) { try { return new TextDecoder((cs || 'utf-8').toLowerCase().replace(/^us-ascii$/, 'utf-8')).decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); } }
function separarCabeceras(t) {
  if (/^\r?\n/.test(t)) return { cabeceras: [], cuerpo: t.replace(/^\r?\n/, ''), crudo: '' };
  const i = t.search(/\r?\n\r?\n/);
  const cab = i < 0 ? t : t.slice(0, i), cuerpo = i < 0 ? '' : t.slice(i).replace(/^\r?\n\r?\n/, '');
  const lista = [];
  cab.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/).forEach(l => { const j = l.indexOf(':'); if (j > 0) lista.push([l.slice(0, j).trim().toLowerCase(), l.slice(j + 1).trim()]); });
  return { cabeceras: lista, cuerpo, crudo: cab };
}
const cabecera = (l, n) => (l.find(([k]) => k === n) || [])[1] || '';
function parametro(v, n) { const m = String(v).match(new RegExp(n + '\\s*=\\s*"?([^";]+)"?', 'i')); return m ? m[1].trim() : ''; }
function decodificarParte(c, cte, cs) {
  const e = String(cte || '').toLowerCase(); let b;
  if (e === 'base64') b = Buffer.from(c.replace(/[^A-Za-z0-9+/=]/g, ''), 'base64');
  else if (e === 'quoted-printable') b = latin1ABytes(c.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
  else b = latin1ABytes(c);
  return decodificar(b, cs);
}
function decodificarEncabezado(v) {
  return String(v || '').replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, (_, cs, t, x) => {
    try { const b = t.toLowerCase() === 'b' ? Buffer.from(x, 'base64') : latin1ABytes(x.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))); return decodificar(b, cs); } catch { return x; }
  });
}
function textosDe(latin1, p = 0) {
  const { cabeceras, cuerpo } = separarCabeceras(latin1);
  const ct = cabecera(cabeceras, 'content-type') || 'text/plain', tipo = ct.split(';')[0].trim().toLowerCase();
  if (tipo.startsWith('multipart/') && p < 6) {
    const borde = parametro(ct, 'boundary'); if (!borde) return { plano: '', html: '' };
    const partes = ('\r\n' + cuerpo).split(new RegExp('\\r?\\n--' + borde.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:--)?[ \\t]*(?=\\r?\\n|$)')).map(x => x.replace(/^\r?\n/, ''));
    const r = { plano: '', html: '' };
    partes.forEach(x => { if (!x.trim()) return; const y = textosDe(x, p + 1); r.plano = r.plano || y.plano; r.html = r.html || y.html; });
    return r;
  }
  if (tipo === 'message/rfc822' && p < 6) return textosDe(cuerpo, p + 1);
  const t = decodificarParte(cuerpo, cabecera(cabeceras, 'content-transfer-encoding'), parametro(ct, 'charset'));
  if (tipo === 'text/plain') return { plano: t, html: '' };
  if (tipo === 'text/html') return { plano: '', html: t };
  return { plano: '', html: '' };
}
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', dollar: '$' };
function htmlATexto(h) {
  return String(h).replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d|table)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, e) => ENT[e] ?? m).replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}
function autenticacion(lista) {
  const dkim = new Set(); let deConfianza = false;
  lista.filter(([k]) => k === 'authentication-results').forEach(([, v]) => {
    const srv = v.split(';')[0].trim().toLowerCase();
    if (!CONFIABLES.some(c => coincide(srv, c))) return;
    deConfianza = true;
    v.split(';').forEach(p => {
      if (!/\bdkim\s*=\s*pass\b/i.test(p)) return;
      const d = p.match(/header\.d\s*=\s*([a-z0-9.-]+)/i) || p.match(/header\.i\s*=\s*@?([a-z0-9.-]+)/i);
      if (d) dkim.add(d[1].toLowerCase());
    });
  });
  return { deConfianza, dkim: [...dkim] };
}

/* ---------- Entender el aviso ---------- */
function parseMonto(s) {
  if (!s) return 0;
  s = String(s).replace(/[^\d.,]/g, '');
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.'); let dec = -1;
  if (lc > -1 && ld > -1) dec = Math.max(lc, ld); else { const p = Math.max(lc, ld); if (p > -1 && s.length - p - 1 !== 3) dec = p; }
  const ent = (dec > -1 ? s.slice(0, dec) : s).replace(/[.,]/g, ''), fr = dec > -1 ? s.slice(dec + 1).replace(/[.,]/g, '') : '';
  const n = parseFloat(ent + (fr ? '.' + fr : '')); return isNaN(n) ? 0 : Math.round(n * 100) / 100;
}
const sacar = (t, re) => { const m = t.match(re); return m ? String(m[1]).trim() : ''; };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const EGRESO = /(transferiste|enviaste|pagaste|compraste|retiraste|compra en|compra por|retiro|débito|debito|avance|pago de tu)/i;
const INGRESO = /(recib|recepci|te envi|te lleg|te transfiri|abono|consign|ingres|venta)/i;
function leerBreB(asunto, c) {
  const t = asunto + '\n' + c;
  if (EGRESO.test(asunto)) return { tipo: 'egreso' };
  if (!INGRESO.test(t) && !/bre-?b/i.test(t)) return { tipo: 'otro' };
  const estadoTx = sacar(c, /Estado:\s*([A-Za-zÁÉÍÓÚáéíóú]+)/);
  if (/rechaz|fall|revers|anul/i.test(estadoTx)) return { tipo: 'egreso' };
  let monto = parseMonto(sacar(c, /(?:Monto|Valor)(?: de la venta| recibido| de la transacci[oó]n)?\s*:?\s*\$?\s*([\d][\d.,]*)/i));
  if (!monto) monto = parseMonto(sacar(t, /por\s*\$\s*([\d][\d.,]*)/i));
  if (!monto) monto = parseMonto(sacar(t, /\$\s?([\d][\d.,]*)/));
  return { tipo: 'ingreso', parser: 'breb', monto, estadoTx,
    referencia: sacar(c, /Referencia\s*:?\s*([A-Za-z0-9\-]{3,40})/i),
    pagador: sacar(c, /(?:Pagador|Nombre del pagador|Remitente|Enviado por|Cliente)\s*:?\s*([^\n\r]{2,80})/i).slice(0, 80) };
}
function leerGenerico(asunto, c) {
  const t = asunto + '\n' + c;
  if (EGRESO.test(asunto)) return { tipo: 'egreso' };
  let monto = parseMonto(sacar(t, /(?:recib\w*|transferencia|abono|consignaci[oó]n|valor|monto|por)[^$\d]{0,40}(?:\$|COP)\s?([\d][\d.,]*)/i));
  if (!monto) monto = parseMonto(sacar(t, /(?:\$|COP)\s?([\d][\d.,]*)/i));
  let pagador = sacar(t, /(?:remitente|ordenante|pagador|de parte de|enviado por)\s*:?\s*([^\n\r,.]{3,60})/i);
  if (!pagador) pagador = sacar(t, /\bde\s+([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ]+){1,4})/);
  const referencia = sacar(t, /(?:referencia|comprobante|n[uú]mero de (?:aprobaci[oó]n|transacci[oó]n|comprobante))\s*(?:no\.?|#)?\s*:?\s*([A-Za-z0-9\-]{4,40})/i);
  return { tipo: INGRESO.test(t) ? 'ingreso' : 'dudoso', parser: 'generico', monto, estadoTx: '', referencia, pagador: pagador.slice(0, 80) };
}
const diaColombia = ms => new Date(ms - 5 * 3600e3).toISOString().slice(0, 10);

/* ---------- Procesar ---------- */
async function procesar(latin1, base = db) {
  const cfg = base.doc('config/correo');
  const priv = (await cfg.get()).data() || {};
  const guardar = o => cfg.set(o, { merge: true });
  const { cabeceras, crudo: cabTexto } = separarCabeceras(latin1);
  const asunto = decodificarEncabezado(cabecera(cabeceras, 'subject')).slice(0, 300);
  const deTxt = decodificarEncabezado(cabecera(cabeceras, 'from'));
  const de = ((deTxt.match(/<([^>]+)>/) || [])[1] || (deTxt.match(/[^\s<>"]+@[^\s<>"]+/) || [''])[0]).toLowerCase();
  const dominio = de.split('@')[1] || '';
  const t = textosDe(latin1);
  let texto = ((t.plano && t.plano.trim().length > 40) ? t.plano : htmlATexto(t.html || t.plano || '')).replace(/\r/g, '');
  if (/<(html|body|table|td|div|br|p)\b/i.test(texto)) texto = htmlATexto(texto);
  const auth = autenticacion(cabeceras), ahora = Date.now();
  const fechaMs = Date.parse(cabecera(cabeceras, 'date')) || ahora;
  const diag = { de, asunto: asunto.slice(0, 140), firmas: (auth.dkim.join(', ') || 'sin firmas') + (auth.deConfianza ? '' : ' (sin verificar)'), ms: ahora };
  const ignorar = motivo => { const l = (priv.ignorados || []).slice(-7); l.push({ de, asunto: asunto.slice(0, 140), motivo, ms: ahora }); return l; };

  // Confirmación del reenvío de Gmail
  if (de === 'forwarding-noreply@google.com' || /(confirmaci[óo]n de reenv[ií]o|forwarding confirmation)/i.test(asunto)) {
    const todo = asunto + '\n' + texto + '\n' + String(t.html || '').replace(/&amp;/g, '&');
    const codigo = (asunto.match(/#\s?(\d{5,12})/) || todo.match(/(?:c[óo]digo|code)\D{0,40}(\d{6,12})/i) || [])[1] || '';
    const enlace = (todo.match(/https:\/\/(?:mail-settings\.google\.com|mail\.google\.com|isolated\.mail\.google\.com)\/[^\s"<>')]+/) || [])[0] || '';
    const cuenta = ((asunto + ' ' + texto).match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/) || [''])[0].toLowerCase();
    await guardar({ gmailCodigo: codigo, gmailLink: enlace, gmailFirma: auth.dkim.some(d => coincide(d, 'google.com')), gmailDe: cuenta, gmailMs: ahora, ultimoCorreoMs: ahora, diagnostico: diag });
    return 'código de Gmail guardado';
  }

  const banco = BANCOS.find(x => x.bases.some(b => coincide(dominio, b)));
  if (!banco) { await guardar({ ultimoCorreoMs: ahora, diagnostico: diag, ignorados: ignorar('No es de un banco') }); return 'no es de un banco'; }
  const firmado = auth.deConfianza && auth.dkim.some(d => banco.bases.some(b => coincide(d, b)));
  const alerta = async tipo => {
    await base.collection('alertas_pago').add({ tipo, from: de, asunto, fechaMs, dia: diaColombia(fechaMs), creadoMs: ahora });
    await guardar({ ultimoCorreoMs: ahora, diagnostico: diag, ignorados: ignorar(tipo === 'correo_sin_firma' ? 'Sin firma válida del banco' : 'Viene de otra cuenta de Gmail') });
  };
  if (!firmado) { await alerta('correo_sin_firma'); return 'sin firma válida del banco'; }
  if (priv.gmailDe && !cabTexto.toLowerCase().includes(priv.gmailDe)) { await alerta('correo_de_otra_cuenta'); return 'viene de otra cuenta'; }

  const formatoBreB = /bre-?b|detalle de tu venta/i.test(asunto) || (/Monto\s*:?/i.test(texto) && /Pagador\s*:?/i.test(texto));
  let d = (formatoBreB || banco.banco === 'Nequi') ? leerBreB(asunto, texto) : leerGenerico(asunto, texto);
  if ((d.tipo === 'ingreso' || d.tipo === 'dudoso') && !d.monto) {
    const g = leerGenerico(asunto, texto);
    if (g.monto) d = { ...g, tipo: 'ingreso', pagador: d.pagador || g.pagador, referencia: d.referencia || g.referencia };
  }
  if (d.tipo === 'egreso' || d.tipo === 'otro') { await guardar({ ultimoCorreoMs: ahora, diagnostico: diag, ignorados: ignorar('Aviso del banco que no es un pago recibido') }); return 'aviso que no es pago recibido'; }

  const listo = d.tipo === 'ingreso' && d.monto > 0;
  const id = 'm_' + crypto.createHash('sha1').update(cabecera(cabeceras, 'message-id') + '|' + asunto + '|' + fechaMs + '|' + d.monto).digest('hex').slice(0, 32);
  try {
    await base.collection('pagos_banco').doc(id).create({
      banco: banco.banco, monto: d.monto || 0, pagador: d.pagador || '', referencia: d.referencia || '', estadoTx: d.estadoTx || '',
      estado: listo ? 'libre' : 'revisar', parser: d.parser, asunto, texto: texto.slice(0, 1500),
      fechaMs, dia: diaColombia(fechaMs), recibidoMs: ahora
    });
  } catch (e) { if (e.code === 6 || /already exists/i.test(e.message)) return 'pago repetido ' + id; throw e; }
  await guardar({ ultimoCorreoMs: ahora, ultimoBancoMs: ahora, diagnostico: diag });
  return 'pago guardado ' + id + ' por ' + d.monto + ' (' + (listo ? 'libre' : 'revisar') + ')';
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  if (!process.env.CORREO_SECRET || req.headers['x-conty-secret'] !== process.env.CORREO_SECRET) return res.status(401).json({ error: 'No autorizado' });
  try {
    const { to = '', raw = '' } = req.body || {};
    const buzon = String(process.env.CORREO_BUZON || '').toLowerCase().split('@')[0];
    if (buzon && String(to).toLowerCase() !== buzon) return res.json({ resultado: 'dirección ' + to + ' no es la de este negocio' });
    const resultado = await procesar(Buffer.from(String(raw), 'base64').toString('latin1'));
    console.log('RESULTADO: ' + resultado);
    res.json({ ok: 1, resultado });
  } catch (e) { console.log('Error: ' + e.message); res.status(500).json({ error: e.message }); }
};
module.exports.procesar = procesar;
