const admin=require('firebase-admin');
if(!admin.apps.length)admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore();
async function user(req,roles){const t=(req.headers.authorization||'').replace('Bearer ','');const d=await admin.auth().verifyIdToken(t);const u=await db.doc('usuarios/'+d.uid).get();if(!u.exists||(roles&&!roles.includes(u.data().rol)))throw new Error('Sin permiso');return u.data()}
const fmt=n=>'$'+Math.round(n).toLocaleString('es-CO');
const hoy=()=>Date.parse(new Date(Date.now()-5*36e5).toISOString().slice(0,10)); // Colombia UTC-5
const dias=x=>Math.round((hoy()-Date.parse(x.venc))/864e5);
// Parámetros de la plantilla: {{1}} nombre, {{2}} cuota, {{3}} moto, {{4}} valor, {{5}} fecha
const params=(x,k,m,desc)=>{const d=dias(x);return[k.n.split(' ')[0],String(x.n),desc||((m.ma||'')+' '+(m.mo||'')).trim()||'compra',fmt(x.v-x.p),d<0?'vence el '+x.venc:d==0?'vence hoy':'venció el '+x.venc]};
async function wa(to,p){const t=String(to).replace(/\D/g,'');
const r=await fetch(`https://graph.facebook.com/v21.0/${process.env.WA_PHONE_ID}/messages`,{method:'POST',headers:{Authorization:'Bearer '+process.env.WA_TOKEN,'Content-Type':'application/json'},
body:JSON.stringify({messaging_product:'whatsapp',to:t.startsWith('57')?t:'57'+t,type:'template',template:{name:process.env.WA_TEMPLATE||'recordatorio_cuota',language:{code:'es'},components:[{type:'body',parameters:p.map(text=>({type:'text',text}))}]}})});
return{ok:r.ok,body:await r.text()}}
module.exports={admin,db,user,fmt,dias,params,wa};
