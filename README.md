# Conty Concesionarios

## 1. Firebase
1. Crear proyecto, activar Authentication > Email/Password y crear Firestore.
2. Firestore > Rules: pegar `firestore.rules` (cambiar admin@contyconse.com) > Publish.
3. Project settings > app web > copiar `firebaseConfig` y pegarlo en `const FB=` de `index.html`.
4. En `index.html` cambiar `const OWNER=` por tu correo (el mismo de las reglas).
5. Authentication > Settings > Authorized domains > agregar el dominio de Vercel.

## 2. GitHub y Vercel
Subir todos los archivos al repo (Add file > Upload files) e importar en Vercel (framework Other).

## 3. Primer uso
Abrir la URL > Crear cuenta con el correo OWNER. Se vuelve admin y se cargan datos de ejemplo.
Desde la pestaña Usuarios crea vendedores y cobradores.

## Datos
Colecciones: motos, clientes, creditos, ventas, pagos, gestiones, prospectos, usuarios.
Públicas: catalogo (sin costos), portal (cédula_últimos4 del celular), solicitudes y avisos (solo crear).

## 4. Servidor (WhatsApp automático y factura DIAN)
En Vercel > Settings > Environment Variables:
- FIREBASE_SERVICE_ACCOUNT: JSON de Firebase > Project settings > Service accounts > Generate new private key
- CRON_SECRET: cualquier texto largo y secreto (Vercel lo manda al cron)
- WA_PHONE_ID y WA_TOKEN: de Meta for Developers > WhatsApp > API Setup (token permanente de usuario del sistema)
- WA_TEMPLATE: nombre de la plantilla aprobada (por defecto `recordatorio_cuota`, idioma es)
- FACT_URL, FACT_TOKEN, IVA_MOTOS: del proveedor tecnológico DIAN y tu contador

Plantilla de WhatsApp (categoría Utilidad), cuerpo con 5 variables:
`Hola {{1}}, tu cuota {{2}} de la moto {{3}} por {{4}} {{5}}. Gracias por tu pago.`

El cron corre todos los días a las 8:00 a.m. (Colombia): avisa 5 y 2 días antes, el día del vencimiento, y 1 y 5 días después. No repite envíos (colección `envios`).
Redeploy después de crear las variables.

## Taller
Pestañas **Taller**, **Citas taller** y **Repuestos** (admin, vendedor y el rol nuevo **mecánico**).
- Órdenes de trabajo: cliente, moto (si se la compró al concesionario se elige con motor y chasis), kilometraje, tipo de servicio (revisión de garantía, mantenimiento, reparación…), diagnóstico, mecánico, repuestos y mano de obra, descuento, abonos, entrega, aviso por WhatsApp e impresión. Al entregar se descuenta el stock.
- Historial de servicio por moto.
- Citas de taller: el cliente las pide desde la Tienda pública ("Agendar cita de taller"); se confirman, se cancelan o se convierten en orden con "Recibir moto".
- Repuestos y servicios: costo, precio, stock, mínimo y entradas de mercancía; aviso de stock bajo.
- El portal del cliente muestra el estado de su moto en el taller.
- Resumen y Finanzas incluyen los ingresos y la utilidad del taller.

**Vuelve a pegar las reglas de Firestore** (colecciones nuevas: ordenes, repuestos, citas_taller, citas_web).

## Varias categorías de productos (motos, celulares, llantas, baterías…)
- **Ajustes › Categorías**: se crean y editan categorías. *Por unidad* llevan serial (motos: chasis; celulares: IMEI). *Por cantidad* llevan stock (llantas, baterías, accesorios, repuestos). Cada categoría tiene su IVA (para la factura DIAN, confírmalo con tu contador), sus meses de garantía y si se muestra en la tienda.
- **Inventario**: productos por unidad con filtro por categoría y **búsqueda de garantía** por serial, IMEI, chasis, nombre o cédula.
- **Productos**: productos por cantidad y servicios del taller, con stock mínimo y entradas.
- **POS con carrito**: varios productos de distintas categorías en una sola venta, de contado o financiada. El crédito sale por el total.
- **Resumen › Por categoría**: ventas, unidades, margen, cartera y morosidad de cada categoría.
- **Tienda**: filtro por categoría y simulador de cuotas para cualquier producto.

## Verificación de pagos con el banco (igual que Conty Pagos)
El negocio reenvía desde Gmail los avisos de Nequi, Bancolombia y Daviplata a `cconse-xxxx@contypos.app`. Cloudflare los recibe, el Worker los manda a esta app y `api/correo-banco.js` revisa la **firma del banco**, lee el monto y el pagador y lo guarda en `pagos_banco`. Al cobrar por **transferencia o QR** (POS, crédito u orden de taller) la app espera ese valor, se pone verde y lo dice con voz. Un pantallazo nunca confirma un pago.

### 1. Vercel (este proyecto)
Settings › Environment Variables:
| Variable | Valor |
|---|---|
| `CORREO_SECRET` | un texto largo inventado (el mismo va en el Worker) |
| `CORREO_BUZON` | `cconse-xxxx` (la parte antes de @ de la dirección de este cliente) |
| `FIREBASE_SERVICE_ACCOUNT` | ya existe (JSON de la cuenta de servicio) |
Después: Deployments › Redeploy.

### 2. Cloudflare (dominio contypos.app) — un solo Worker para todos los concesionarios
1. Workers & Pages › Create › Worker › nombre `conty-concesionarios-correo` › Deploy › Edit code › pega `cloudflare/worker-concesionarios.js` › Deploy. **Este archivo no hace falta en GitHub.**
2. Settings › Variables and Secrets:
   - `DESTINOS` (Text): `{"cconse-xxxx":"https://concesionario-moto.vercel.app"}` — agrega una pareja por cada cliente.
   - `CORREO_SECRET` (Secret): el mismo valor de Vercel.
3. contypos.app › Email › Email Routing › Routing rules › Create address: `cconse-xxxx` › Action **Send to a Worker** › `conty-concesionarios-correo` › Save.

### 3. En la app (lo hace el dueño del negocio)
Ajustes › Verificación de pagos: pega la dirección `cconse-xxxx@contypos.app` y sigue los 5 pasos de Gmail (reenvío, botón verde de confirmación, filtro por remitente del banco, prueba con $1,000).

### Si algo falla
- Cloudflare › `conty-concesionarios-correo` › Observability › busca `RESULTADO:`.
  - `dirección desconocida` → falta la pareja en `DESTINOS`.
  - `401` → `CORREO_SECRET` no es igual en Cloudflare y Vercel.
  - `sin firma válida del banco` → el correo no vino firmado por el banco (posible estafa; queda en Pagos › Alertas).
  - `viene de otra cuenta` → se reenvió desde otro Gmail distinto al que se confirmó.
- Pago **Por revisar**: el lector no entendió el monto; el admin lo corrige en Pagos › Ver correo.

**Vuelve a pegar las reglas de Firestore** (colecciones nuevas: categorias, config, pagos_banco, alertas_pago).

## Fotos de productos
En **Inventario** y **Productos** cada producto tiene el botón 📷 con el número de fotos (gris si tiene menos de 4). Se pueden subir hasta 6 desde la cámara o la galería; la primera es la principal en la tienda. Las fotos se comprimen en el dispositivo (unos 130 KB cada una) y se guardan en Firestore (`fotos` y `fotos_th`), así que funcionan en el plan gratis de Firebase. En la tienda la tarjeta muestra la foto principal y **Ver fotos** abre la galería.
**Vuelve a pegar las reglas de Firestore** (colecciones nuevas: fotos, fotos_th).
