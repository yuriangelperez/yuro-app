package expo.modules.yuronotificaciones

import android.app.Notification
import android.content.ComponentName
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject

class NotificacionesService : NotificationListenerService() {
  companion object {
    // Solo en memoria: si Android mata el proceso vuelve a false y se queda así hasta que de verdad reenlace el servicio.
    // Las marcas guardadas en Cola no sirven para eso: siguen diciendo "conectado" aunque el servicio ya esté muerto.
    @Volatile var vivo = false
  }

  // Se anota cuándo Android conectó o cortó el servicio: así la app puede decir si de verdad está escuchando
  override fun onListenerConnected() {
    vivo = true
    Cola.marcar(applicationContext, Cola.CONECTADO)
    Aviso.fijo(this)
  }

  override fun onListenerDisconnected() {
    vivo = false
    Aviso.soltarFijo(this)
    Cola.marcar(applicationContext, Cola.DESCONECTADO)
    if (Build.VERSION.SDK_INT >= 24) requestRebind(ComponentName(this, NotificacionesService::class.java)) // pide volver a conectarse
  }

  override fun onDestroy() {
    vivo = false
    super.onDestroy()
  }

  override fun onNotificationPosted(sbn: StatusBarNotification) {
    try {
      val paquete = sbn.packageName ?: return
      if (paquete == applicationContext.packageName) return
      Cola.vista(applicationContext, paquete) // solo hora y paquete, para el diagnóstico (el texto no se guarda acá)
      val n = sbn.notification ?: return
      if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return // el resumen de un grupo repite las notificaciones individuales

      val extras = n.extras
      val titulo = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
      val texto = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: ""
      if (titulo.isBlank() && texto.isBlank()) return

      // El nombre visible de la app puede no estar disponible (visibilidad de paquetes): en ese caso se usa el paquete.
      val app = try {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(paquete, 0)).toString()
      } catch (e: Exception) {
        paquete
      }
      if (!Cola.coincide(applicationContext, app, paquete)) return

      Cola.agregar(
        applicationContext,
        JSONObject().put("paquete", paquete).put("app", app).put("titulo", titulo).put("texto", texto).put("hora", sbn.postTime),
      )
      TareaAvisosService.lanzar(applicationContext) // guarda el movimiento ya, aunque la app esté cerrada
      // Plata que entró desde otra cuenta tuya: Yuro pregunta al toque de dónde vino (la respuesta se da en la app)
      // Si no, cualquier otro gasto o ingreso detectado se avisa igual ("Yuro detectó un gasto de $17.000")
      if (Aviso.esEntrante("$titulo $texto")) Aviso.preguntar(applicationContext, app, "$titulo $texto", sbn.postTime)
      else Aviso.movimiento(applicationContext, app, titulo, texto, sbn.postTime)
    } catch (e: Exception) {
      // Una notificación rara nunca debe tumbar el servicio
    }
  }
}
