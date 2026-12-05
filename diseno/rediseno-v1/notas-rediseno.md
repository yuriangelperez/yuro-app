# Yuro · Rediseño v1 (fase 1: solo diseño)

## Qué cambia
- **Inicio más liviano.** Hoy el Resumen tiene más de 15 bloques. Propuesta: saludo + "Para gastar hoy" + "Te quedaría a fin de mes", un aviso de gastos anotados solos, las **sugerencias de la IA** y los últimos movimientos. Presupuestos, cuotas, deudas, reservas y gráficos pasan a "Análisis" y "Más".
- **Barra inferior de 4 pestañas + botón "+" central:** Inicio, Movimientos, Análisis, Más (Cuotas, Ahorros, Deudas, Reservas, Ajustes…).
- **IA en el Inicio:** la primera sugerencia se resuelve ahí mismo ("Sí, Transporte" / Cambiar / descartar). "Ver las 4" abre la lista completa con antes → después, nivel de seguridad y "recordar siempre" (crea una regla).
- **Movimientos automáticos identificados:** logo del banco + etiqueta "Auto"; los que la IA no resolvió quedan marcados "¿Qué categoría es?" y en el filtro "Para revisar".
- **Detalle transparente:** muestra el texto del aviso original con el monto, comercio y tarjeta resaltados.
- Se mantiene la paleta actual (fondo oscuro, rosa #ff4fa3) y se suma un violeta para todo lo que hace la IA o es automático.

## Viabilidad técnica de leer notificaciones (fase 2)
- **Android: sí.** Yuro ya tiene `NotificationListenerService` (modules/yuro-notificaciones). Hoy el servicio guarda los avisos en una cola aunque la app esté cerrada, pero los convierte en movimientos recién cuando abrís la app.
- Para que se **registren con la app cerrada** (pantalla 07): procesar la cola en segundo plano (Headless JS de React Native o el parser portado a Kotlin) y publicar una notificación propia con acciones "Cambiar categoría" / "No es mío". La IA en la nube no hace falta para esto: la categoría se puede sugerir con las reglas locales y la IA corre después.
- **"Historial":** Android no da el historial completo. Al activar el permiso se pueden leer solo los avisos que todavía están en la bandeja (`getActiveNotifications`); lo anterior no es accesible.
- **Riesgos:** algunas marcas (Xiaomi, Samsung, Motorola) frenan apps en segundo plano: por eso la tarjeta "Quitar del ahorro de batería" (pantalla 10). Google Play pide justificar el uso del permiso de notificaciones en la ficha de la app.
- **iOS: no es posible.** Apple no deja que una app lea notificaciones de otras apps. En iPhone habría que usar alternativas (atajos de Apple Pay, compartir el aviso, o conexiones por API como Mercado Pago).
