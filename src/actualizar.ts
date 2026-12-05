import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

// EAS Update: los cambios de pantallas y lógica se publican sin generar un APK nuevo. Al abrir Yuro se fija si hay una versión
// nueva para este APK y, si la hay, la baja y se reinicia al toque (sin esperar a la próxima vez que la abras).
// Lo nativo (el lector de avisos de Android) sigue necesitando un APK: para eso se sube "version" en app.json.
export const buscarActualizacion = async () => {
  if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) return;
  try {
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) return;
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
  } catch {
    // sin internet o el servidor no respondió: sigue con la versión que ya tiene
  }
};
