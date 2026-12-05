package expo.modules.yuronotificaciones

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.service.notification.NotificationListenerService
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class YuroNotificacionesModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("YuroNotificaciones")

    // ¿El usuario ya activó "Acceso a notificaciones" para esta app?
    Function("tieneAcceso") {
      val activos = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: ""
      activos.contains(context.packageName)
    }

    // Abre la pantalla del sistema donde se activa el acceso (no se puede activar desde la app).
    Function("abrirAjustes") {
      context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    // Si Android no conectó el servicio (pasa tras dar el permiso o en marcas que lo cortan), se lo apaga y prende
    // para que el sistema lo vuelva a enlazar. No toca el permiso.
    Function("reconectar") {
      val cn = ComponentName(context, NotificacionesService::class.java)
      val pm = context.packageManager
      pm.setComponentEnabledSetting(cn, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP)
      pm.setComponentEnabledSetting(cn, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
      if (Build.VERSION.SDK_INT >= 24) NotificationListenerService.requestRebind(cn)
    }

    Function("estado") { Cola.estado(context) }

    // ¿Android ya deja a Yuro funcionar en segundo plano (sin optimización de batería)?
    Function("sinAhorroBateria") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    // Muestra el cartel de Android para permitirlo con un toque; si la marca no lo tiene, abre la lista de Batería
    Function("pedirSinAhorroBateria") {
      val directo = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(directo)
      } catch (e: Exception) {
        context.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    // Permiso para que Yuro muestre sus propias notificaciones (Android 13+ lo pregunta; antes viene dado)
    Function("permisoAvisos") { Aviso.permitido(context) }

    AsyncFunction("pedirPermisoAvisos") { promise: Promise ->
      if (Build.VERSION.SDK_INT < 33) {
        promise.resolve(true)
      } else {
        Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, Manifest.permission.POST_NOTIFICATIONS)
      }
    }

    Function("setPalabras") { palabras: List<String> -> Cola.setPalabras(context, palabras) }

    Function("leer") { Cola.leer(context) }

    Function("quitar") { n: Int -> Cola.quitar(context, n) }
  }
}
