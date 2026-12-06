package expo.modules.yuronotificaciones

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build

// Notificaciones propias de Yuro cuando un aviso del banco trae un movimiento:
// - plata que entró desde otra cuenta tuya ("Te transferiste $X", "Ingresaste $X"): pregunta de qué cuenta vino (se responde en la app);
// - cualquier otro gasto o ingreso: "Yuro detectó un gasto de $X".
// Al tocarlas se abre Yuro, que procesa el aviso. El texto no sale del teléfono.
object Aviso {
  private const val CANAL = "yuro_movimientos"
  private const val CANAL_DETECTADOS = "yuro_detectados"
  // Las mismas palabras que usa src/notifParser.ts para saber si un aviso es un gasto o un ingreso (mantener en sintonía)
  private val EGRESO = Regex("""(?<![a-záéíóúñ])(hiciste un pago|realizaste un pago|pagaste|enviaste|transferiste|compraste|retiraste|extrajiste|pagamos|debitamos|se debit[oó]|d[eé]bito|consumo|compra|pago realizado|pago enviado|transferencia enviada|transferencia realizada|extracci[oó]n)(?![a-záéíóúñ])""", RegexOption.IGNORE_CASE)
  private val INGRESO = Regex("""(?<![a-záéíóúñ])(recibiste|te pagaron|te enviaron|te envi[oó]|te transfirieron|te transfiri[oó]|te depositaron|te mandaron|te mand[oó]|te pag[oó]|te transferiste|ingresaste|cobraste|acreditamos|se acredit[oó]|acreditaci[oó]n|dep[oó]sito recibido|ingres[oó]|transferencia recibida|pago recibido|cobro)(?![a-záéíóúñ])""", RegexOption.IGNORE_CASE)
  private val ENTRANTE = Regex("(?i)(te transferiste|ingresaste)")
  private val MONTO = Regex("(US\\\$|U\\\$S|USD|\\\$)\\s*[\\d.,]*\\d") // "$ 17.000", "US$ 50"

  fun permitido(ctx: Context): Boolean =
    Build.VERSION.SDK_INT < 33 || ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

  fun esEntrante(texto: String): Boolean = ENTRANTE.containsMatchIn(texto)

  @Suppress("DEPRECATION")
  fun builder(ctx: Context, canal: String = CANAL): Notification.Builder =
    if (Build.VERSION.SDK_INT >= 26) Notification.Builder(ctx, canal) else Notification.Builder(ctx)

  fun canal(nm: NotificationManager, id: String, nombre: String, descripcion: String, importancia: Int) {
    if (Build.VERSION.SDK_INT < 26 || nm.getNotificationChannel(id) != null) return
    val c = NotificationChannel(id, nombre, importancia)
    c.description = descripcion
    nm.createNotificationChannel(c)
  }

  private const val CANAL_ATENTO = "yuro_atento"
  private const val ID_FIJO = 7001

  // Notificación fija y silenciosa: con el servicio en primer plano, el ahorro de batería de algunos teléfonos (TCL, etc.) lo mata menos.
  // Si Android no deja (permiso, límites del sistema), no pasa nada: el lector sigue como antes.
  fun fijo(servicio: Service) {
    try {
      val nm = servicio.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      canal(nm, CANAL_ATENTO, "Yuro atento a tus avisos", "Aviso fijo y silencioso que mantiene activa la lectura de tus notificaciones", NotificationManager.IMPORTANCE_MIN)
      val abrir = servicio.packageManager.getLaunchIntentForPackage(servicio.packageName)
      val pi = abrir?.let { PendingIntent.getActivity(servicio, ID_FIJO, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
      val n = builder(servicio, CANAL_ATENTO)
        .setSmallIcon(icono(servicio))
        .setContentTitle("Yuro está atento a tus avisos")
        .setContentText("Anota tus movimientos apenas llegan. Podés ocultar esta notificación desde los ajustes del teléfono.")
        .setContentIntent(pi)
        .setOngoing(true)
        .setShowWhen(false)
        .build()
      when {
        Build.VERSION.SDK_INT >= 34 -> servicio.startForeground(ID_FIJO, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        Build.VERSION.SDK_INT >= 29 -> servicio.startForeground(ID_FIJO, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST)
        else -> servicio.startForeground(ID_FIJO, n)
      }
    } catch (e: Exception) {
      // Android puede negarse: se sigue sin primer plano
    }
  }

  @Suppress("DEPRECATION")
  fun soltarFijo(servicio: Service) {
    try {
      if (Build.VERSION.SDK_INT >= 24) servicio.stopForeground(Service.STOP_FOREGROUND_REMOVE) else servicio.stopForeground(true)
    } catch (e: Exception) {
      // ya no estaba en primer plano
    }
  }

  // Al tocarla se abre yuro://aviso?t=<hora del aviso>: la app busca el movimiento que salió de ese aviso y lo muestra
  // (o la pregunta de "¿de qué cuenta vino?"). Si por algo no se puede, abre Yuro como siempre.
  private fun alAbrir(ctx: Context, id: Int, hora: Long): PendingIntent? {
    val link = Intent(Intent.ACTION_VIEW, Uri.parse("yuro://aviso?t=$hora")).setPackage(ctx.packageName)
    val abrir = if (link.resolveActivity(ctx.packageManager) != null) link else ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return null
    abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(ctx, id, abrir, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun icono(ctx: Context) = ctx.applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_dialog_info

  // Cualquier gasto o ingreso que Yuro sacó de un aviso del banco ("Le transferiste $100 a Patricia", "Hiciste un pago a…").
  // Solo los que llegan por avisos: lo que cargás a mano o trae la integración de Mercado Pago no pasa por acá.
  fun movimiento(ctx: Context, app: String, titulo: String, texto: String, hora: Long) {
    if (!permitido(ctx)) return
    val junto = "$titulo $texto"
    val monto = MONTO.find(junto)?.value ?: return
    val e = EGRESO.find(junto)?.range?.first ?: -1
    val i = INGRESO.find(junto)?.range?.first ?: -1
    if (e < 0 && i < 0) return // promociones, avisos de seguridad, etc.
    val ingreso = i >= 0 && (e < 0 || i < e)
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    canal(nm, CANAL_DETECTADOS, "Movimientos detectados", "Cada gasto o ingreso que Yuro anota de los avisos de tus bancos", NotificationManager.IMPORTANCE_DEFAULT)
    // Mismo aviso repetido (el banco lo actualiza) = misma notificación: se reemplaza en vez de duplicarse
    val id = "$app|$titulo|$texto".hashCode()
    val cuerpo = listOf(titulo, texto).filter { it.isNotBlank() }.joinToString(" · ")
    val n = builder(ctx, CANAL_DETECTADOS)
      .setSmallIcon(icono(ctx))
      .setContentTitle(if (ingreso) "Yuro detectó un ingreso de $monto" else "Yuro detectó un gasto de $monto")
      .setContentText(cuerpo)
      .setStyle(Notification.BigTextStyle().bigText("$cuerpo\nTocá para verlo o ponerle categoría."))
      .setSubText(if (app.contains('.')) null else app)
      .setContentIntent(alAbrir(ctx, id, hora))
      .setAutoCancel(true)
      .build()
    nm.notify(id, n)
  }

  fun preguntar(ctx: Context, app: String, texto: String, hora: Long) {
    if (!permitido(ctx)) return
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    canal(nm, CANAL, "Movimientos para revisar", "Yuro te pregunta por la plata que pasaste entre tus cuentas", NotificationManager.IMPORTANCE_HIGH)
    val id = (hora % Int.MAX_VALUE).toInt()
    val pi = alAbrir(ctx, id, hora) ?: return
    // Si Android no deja leer el nombre visible de la app, "app" es el paquete (com.algo…): se usa un título general
    val titulo = if (app.contains('.')) "¿Pasaste plata entre tus cuentas?" else "¿Pasaste plata a $app?"
    val monto = MONTO.find(texto)?.value
    val cuerpo = (if (monto != null) "Entraron $monto. " else "") + "Tocá para elegir de qué cuenta vino."
    val n = builder(ctx)
      .setSmallIcon(icono(ctx))
      .setContentTitle(titulo)
      .setContentText(cuerpo)
      .setStyle(Notification.BigTextStyle().bigText(cuerpo))
      .setContentIntent(pi)
      .setAutoCancel(true)
      .build()
    nm.notify(id, n)
  }
}
