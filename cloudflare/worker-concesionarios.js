// ===== Conty Concesionarios · Worker de correos =====
// Recibe los avisos del banco que cada negocio reenvía desde Gmail a cconse-xxxx@contypos.app
// y los entrega a la app de ese negocio en Vercel (/api/correo-banco), que revisa la firma del banco y guarda el pago.
// Variables (Settings > Variables and Secrets):
//   DESTINOS      (Text)   {"cconse-abc123":"https://concesionario-moto.vercel.app"}   <- una línea por cliente
//   CORREO_SECRET (Secret) el mismo valor que CORREO_SECRET en Vercel
export default {
  async email(message, env, ctx) {
    const local = String(message.to || '').toLowerCase().split('@')[0];
    let destinos = {};
    try { destinos = JSON.parse(env.DESTINOS || '{}'); } catch (e) { console.log('DESTINOS no es un JSON válido'); }
    const url = destinos[local];
    if (!url) { console.log('RESULTADO: dirección desconocida ' + local); message.setReject('Dirección desconocida'); return; }
    const bytes = new Uint8Array(await new Response(message.raw).arrayBuffer());
    let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const r = await fetch(url.replace(/\/$/, '') + '/api/correo-banco', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-conty-secret': env.CORREO_SECRET || '' },
      body: JSON.stringify({ to: local, raw: btoa(s) })
    });
    const t = await r.text();
    console.log('RESULTADO: ' + local + ' -> ' + r.status + ' ' + t.slice(0, 300));
    if (r.status >= 500) throw new Error('La app no respondió (' + r.status + '); Gmail lo volverá a intentar');
  }
};
