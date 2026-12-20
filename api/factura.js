const {db,user}=require('./_lib');
// ADAPTADOR: ajusta los nombres de campos al proveedor tecnológico DIAN que elijas.
module.exports=async(req,res)=>{try{await user(req,['admin','vendedor']);const id=(req.body||{}).v;const vr=db.doc('ventas/'+id),vs=await vr.get();if(!vs.exists)throw new Error('Venta no existe');const v=vs.data();if(v.fe)throw new Error('Ya tiene factura '+(v.fe.num||''));
const [k,m]=await Promise.all([db.doc('clientes/'+v.cl).get(),db.doc('motos/'+v.m).get()]);const c=k.data()||{},mo=m.data()||{};
const doc={referencia:v.id,fecha:v.f,forma_pago:v.t=='c'?'contado':'credito',
cliente:{tipo_documento:'CC',documento:c.ced,nombre:c.n,telefono:c.tel,correo:c.email||''},
items:[{codigo:mo.id,descripcion:`${mo.ma} ${mo.mo} ${mo.cc}cc color ${mo.col} motor ${mo.mt} chasis ${mo.ch}`,cantidad:1,valor_unitario:v.pr,descuento:v.d||0,iva_porcentaje:+(process.env.IVA_MOTOS||0)}]};
const r=await fetch(process.env.FACT_URL,{method:'POST',headers:{Authorization:'Bearer '+process.env.FACT_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(doc)});const j=await r.json().catch(()=>({}));
if(!r.ok)throw new Error('Proveedor: '+JSON.stringify(j).slice(0,200));
const fe={estado:'emitida',num:j.numero||j.number||'',cufe:j.cufe||'',url:j.url||j.pdf||'',at:Date.now()};await vr.update({fe});res.json(fe)}catch(e){res.status(400).json({error:e.message})}}
