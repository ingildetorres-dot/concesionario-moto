const {db,user,params,wa}=require('./_lib');
module.exports=async(req,res)=>{try{await user(req,['admin','cobrador']);const {c,n}=req.body||{};
const cs=await db.doc('creditos/'+c).get();if(!cs.exists)throw new Error('Crédito no existe');const cr=cs.data(),x=cr.cuotas.find(y=>y.n==n);if(!x)throw new Error('Cuota no existe');
const [k,m]=await Promise.all([db.doc('clientes/'+cr.cl).get(),cr.m?db.doc('motos/'+cr.m).get():Promise.resolve({data:()=>({})})]);const kd=k.data();if(!kd||!kd.tel)throw new Error('Cliente sin teléfono');
const r=await wa(kd.tel,params(x,kd,m.data()||{},cr.desc));if(!r.ok)throw new Error('WhatsApp: '+r.body.slice(0,200));res.json({ok:1})}catch(e){res.status(400).json({error:e.message})}}
