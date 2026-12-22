const {db,user}=require('./_lib');
// ADAPTADOR: ajusta los nombres de campos al proveedor tecnológico DIAN que elijas.
// Cada producto lleva su IVA según su categoría (Ajustes > Categorías). Confírmalo con tu contador.
module.exports=async(req,res)=>{try{await user(req,['admin','vendedor']);const id=(req.body||{}).v;const vr=db.doc('ventas/'+id),vs=await vr.get();if(!vs.exists)throw new Error('Venta no existe');const v=vs.data();if(v.fe)throw new Error('Ya tiene factura '+(v.fe.num||''));
const c=(await db.doc('clientes/'+v.cl).get()).data()||{};
let items;
if(Array.isArray(v.items)&&v.items.length){
  const tot=v.items.reduce((a,i)=>a+i.c*i.p,0)||1;
  items=await Promise.all(v.items.map(async i=>{let det=i.d;if(i.k=='u'){const m=(await db.doc('motos/'+i.id).get()).data()||{};if(i.cat=='motos')det=`${m.ma} ${m.mo} ${m.cc||''}cc color ${m.col||''} motor ${m.mt||''} chasis ${m.ch||''}`;else det=`${i.d}${i.s?' serial/IMEI '+i.s:''}${m.col?' color '+m.col:''}`}
    return{codigo:i.id,descripcion:det,cantidad:i.c,valor_unitario:i.p,descuento:Math.round((v.d||0)*(i.c*i.p)/tot),iva_porcentaje:+(i.iva??process.env.IVA_MOTOS??0)}}));
}else{
  const mo=v.m?(await db.doc('motos/'+v.m).get()).data()||{}:{};
  items=[{codigo:v.m,descripcion:`${mo.ma} ${mo.mo} ${mo.cc}cc color ${mo.col} motor ${mo.mt} chasis ${mo.ch}`,cantidad:1,valor_unitario:v.pr,descuento:v.d||0,iva_porcentaje:+(process.env.IVA_MOTOS||0)}];
}
const doc={referencia:v.id,fecha:v.f,forma_pago:v.t=='c'?'contado':'credito',
cliente:{tipo_documento:'CC',documento:c.ced,nombre:c.n,telefono:c.tel,correo:c.email||''},items};
const r=await fetch(process.env.FACT_URL,{method:'POST',headers:{Authorization:'Bearer '+process.env.FACT_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(doc)});const j=await r.json().catch(()=>({}));
if(!r.ok)throw new Error('Proveedor: '+JSON.stringify(j).slice(0,200));
const fe={estado:'emitida',num:j.numero||j.number||'',cufe:j.cufe||'',url:j.url||j.pdf||'',at:Date.now()};await vr.update({fe});res.json(fe)}catch(e){res.status(400).json({error:e.message})}}
