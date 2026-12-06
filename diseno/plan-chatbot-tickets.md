# Plan: cargar movimientos desde una foto (ticket o comprobante)

Estado: **solo plan, sin construir**. Se implementa cuando la dueña lo apruebe.

## Qué hace

1. En Agregar (o desde el botón +) aparece "Desde una foto".
2. Sacás una foto del ticket o elegís una captura de comprobante (transferencia, pago con QR, factura).
3. Yuro la manda a la IA, que lee: monto, moneda, comercio o destinatario, fecha, hora, medio de pago y, si se puede, la categoría.
4. Se abre la pantalla de alta (`app/nuevo.tsx`) **ya completa**, con un aviso "Leído de la foto: revisá antes de guardar". Nada se guarda sin que confirmes.
5. Si es una transferencia entre tus cuentas (ej. comprobante de MP a Naranja X), la propone como "Entre mis cuentas".

La idea de "chat" va en una segunda etapa: una pantalla de conversación donde además de fotos puedas escribir "gasté 3.500 en la verdulería", y la IA arma el movimiento. La primera etapa (foto → formulario) resuelve lo más útil con mucho menos trabajo.

## Cómo se arma

- **App** (solo JS, va por EAS Update salvo lo de la cámara):
  - Elegir imagen de la galería: `expo-image-picker` (dependencia nueva: hay que aprobarla). Sacar foto con la cámara requiere el permiso de cámara, que entra en un APK.
  - Antes de enviar, la imagen se achica (~1600 px de lado) y se comprime para gastar menos y subir rápido (`expo-image-manipulator`, otra dependencia a aprobar).
  - Con la respuesta se abre `nuevo.tsx` con los campos precargados (mismo mecanismo de parámetros que ya usa).
- **Supabase**: función nueva `ia-ticket` (Deno), igual de protegida que `ia-clasificar`: pide la sesión del usuario (Verify JWT activado) y usa el mismo secreto `GEMINI_API_KEY`.
  - Recibe la imagen en base64 + la lista de categorías y cuentas del usuario.
  - Le pide a Gemini una respuesta en JSON con esquema fijo: `{ monto, moneda, fecha, hora, concepto, metodo, categoria, tipo, confianza }`.
  - Valida todo del lado del servidor: monto numérico > 0, moneda ARS/USD/USDT, fecha válida y no futura, categoría de la lista o vacía.
  - Límite de tamaño (ej. 2 MB) y de uso por usuario (ej. 30 fotos por día) para que nadie dispare costos.
- **Base de datos**: no hace falta tabla nueva. La foto no se guarda en ningún lado.

## Modelo y costo

- Modelo: el mismo Gemini que ya usa la app (`GEMINI_MODEL`, ej. Gemini 2.5 Flash), que lee imágenes. Si falla, `GEMINI_MODEL_RESPALDO`.
- Una foto de ticket son unos pocos miles de tokens de entrada y unos cientos de salida. Con Flash eso queda **muy por debajo de un centavo de dólar por foto** (del orden de USD 0,001). Con el nivel gratuito de Gemini, para uso personal probablemente no se pague nada. (Conviene confirmar los precios vigentes en la página de Google antes de abrirlo a más usuarios.)

## Privacidad

- La foto viaja **solo** a la función de Supabase y de ahí a Gemini, para leerla. No se guarda en Supabase ni en la app; solo queda el movimiento que confirmes.
- Esto es distinto de los avisos del banco (que nunca salen del teléfono): acá la foto **sí sale** del teléfono, porque la lectura la hace la IA. La pantalla lo va a decir claro antes de enviar: "La foto se manda a la IA para leerla y no se guarda".
- Un ticket puede tener datos personales (nombre, últimos dígitos de tarjeta, CUIT). La función le pide a la IA que no devuelva esos datos y solo extraiga lo necesario.
- Igual que hoy: la IA solo sugiere; vos confirmás cada movimiento.

## Etapas y qué necesita

| Etapa | Qué | Cómo llega |
|---|---|---|
| 1 | Elegir captura de la galería → formulario completo | 2 dependencias nuevas (aprobación) + función `ia-ticket` (la subís vos) + update |
| 2 | Sacar foto con la cámara | Permiso de cámara → APK nuevo |
| 3 | Pantalla de chat (texto + fotos) | Update + ajustes a la función |

## Lo que necesito que decidas

1. ¿Aprobás las dependencias `expo-image-picker` y `expo-image-manipulator`?
2. ¿Arrancamos solo con la etapa 1 (capturas de la galería) o incluimos la cámara para el próximo APK?
