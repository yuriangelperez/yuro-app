package expo.modules.yuronotificaciones

import android.content.Context
import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

// Despierta la tarea JS "YuroAvisos" (src/tareaAvisosRegistro.ts) sin abrir pantallas, para guardar el movimiento con la app cerrada
class TareaAvisosService : HeadlessJsTaskService() {
  // Permitida con la app abierta: del lado JS ya se evitan duplicados
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? =
    HeadlessJsTaskConfig("YuroAvisos", Arguments.createMap(), 60_000, true)

  companion object {
    fun lanzar(ctx: Context) {
      try {
        HeadlessJsTaskService.acquireWakeLockNow(ctx) // evita que el teléfono se duerma antes de que arranque la tarea
        ctx.startService(Intent(ctx, TareaAvisosService::class.java))
      } catch (e: Exception) {
        // Android puede negar servicios en segundo plano: queda el procesado al abrir la app
      }
    }
  }
}
