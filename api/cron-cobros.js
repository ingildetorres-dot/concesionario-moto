const {db,dias,params,wa}=require('./_lib');
// Días frente al vencimiento en que se avisa, según la frecuencia del crédito
const DIAS={m:[-5,-2,0,1,5],q:[-3,0,1,5],s:[-1,1,4],d:[1,3,7]}; // diario: solo cuando ya va atrasado
module.exports=async(req,res)=>{if(req.headers.authorization!=='Bearer '+process.env.CRON_SECRET)return res.status(401).end();
const [cs,cl,ms]=await Promise.all(['creditos','clientes','motos'].map(c=>db.collection(c).get()));const CL={},MO={};cl.forEach(d=>CL[d.id]=d.data());ms.forEach(d=>MO[d.id]=d.data());let n=0;
for(const d of cs.docs){const c=d.data(),x=c.cuotas.find(y=>y.p<y.v-.5);if(!x)continue;const dd=dias(x);if(!(DIAS[c.fr]||DIAS.m).includes(dd))continue;
const ref=db.collection('envios').doc(`${c.id}_${x.n}_${dd}`);if((await ref.get()).exists)continue;const k=CL[c.cl];if(!k||!k.tel||k.wa===false)continue;
const r=await wa(k.tel,params(x,k,MO[c.m]||{},c.desc));await ref.set({c:c.id,n:x.n,dd,ok:r.ok,at:Date.now()});n++}
res.json({enviados:n})}
