package expo.modules.yuronotificaciones

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

// Cola de notificaciones capturadas, guardada en el teléfono (SharedPreferences) hasta que la app las procese.
// Solo se guardan las de apps cuyo nombre o paquete contenga alguna de las palabras que la app configuró.
object Cola {
  private const val PREFS = "yuro_notificaciones"
  private const val COLA = "cola"
  private const val PALABRAS = "palabras"
  private const val MAXIMO = 500
  const val CONECTADO = "conectado"
  const val DESCONECTADO = "desconectado"

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  @Synchronized
  fun setPalabras(ctx: Context, palabras: List<String>) {
    prefs(ctx).edit().putString(PALABRAS, JSONArray(palabras.map { it.lowercase() }).toString()).apply()
  }

  fun coincide(ctx: Context, vararg textos: String): Boolean {
    val json = prefs(ctx).getString(PALABRAS, null) ?: return false
    val palabras = JSONArray(json)
    val junto = textos.joinToString(" ").lowercase()
    for (i in 0 until palabras.length()) if (junto.contains(palabras.getString(i))) return true
    return false
  }

  @Synchronized
  fun agregar(ctx: Context, item: JSONObject) {
    val cola = JSONArray(prefs(ctx).getString(COLA, "[]"))
    cola.put(item)
    val recortada = if (cola.length() > MAXIMO) JSONArray((cola.length() - MAXIMO until cola.length()).map { cola.get(it) }) else cola
    prefs(ctx).edit().putString(COLA, recortada.toString()).apply()
  }

  fun marcar(ctx: Context, clave: String) {
    prefs(ctx).edit().putLong(clave, System.currentTimeMillis()).apply()
  }

  // Cualquier notificación que Android le pasó al servicio (de la lista o no)
  @Synchronized
  fun vista(ctx: Context, paquete: String) {
    val p = prefs(ctx)
    p.edit().putLong("vista", System.currentTimeMillis()).putString("vistaPaquete", paquete).putInt("vistas", p.getInt("vistas", 0) + 1).apply()
  }

  fun estado(ctx: Context): String {
    val p = prefs(ctx)
    return JSONObject()
      .put("conectado", p.getLong(CONECTADO, 0)).put("desconectado", p.getLong(DESCONECTADO, 0))
      .put("vivo", NotificacionesService.vivo)
      .put("vista", p.getLong("vista", 0)).put("vistaPaquete", p.getString("vistaPaquete", "")).put("vistas", p.getInt("vistas", 0))
      .toString()
  }

  @Synchronized
  fun leer(ctx: Context): String = prefs(ctx).getString(COLA, "[]") ?: "[]"

  // Quita las primeras `n` (las que la app ya procesó); las que llegaron mientras tanto quedan.
  @Synchronized
  fun quitar(ctx: Context, n: Int) {
    val cola = JSONArray(prefs(ctx).getString(COLA, "[]"))
    val resto = JSONArray((minOf(n, cola.length()) until cola.length()).map { cola.get(it) })
    prefs(ctx).edit().putString(COLA, resto.toString()).apply()
  }
}
