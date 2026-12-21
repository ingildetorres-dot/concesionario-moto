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
