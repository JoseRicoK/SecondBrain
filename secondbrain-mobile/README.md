# LumaDiary para iPhone y Android

Primera implementación nativa con Expo SDK 58 y React Native. Conserva el logo, tonos lavanda, tarjetas claras de la web, con navegación propia de una app. iPhone es la referencia principal; los controles y diseños se adaptan a Android y tabletas.

## Empezar

Desde la raíz del repositorio, con Node 24 LTS:

```sh
npm install
npm run mobile:setup
npm run mobile
```

La configuración local solo contiene la URL y clave pública de Supabase y la URL del backend. El asistente conserva cualquier `.env.local` existente. También se puede completar manualmente el `.env.example`. Nunca copiar claves privadas del servidor.

Para abrir la vista previa con acceso real:

```sh
npm run preview --workspace secondbrain-mobile
```

Abre `http://localhost:8082` e inicia sesión con tu cuenta. iPhone y Android siempre usan autenticación real. Las pruebas automatizadas tienen un servidor separado en el puerto 8085 con datos sintéticos en memoria; no crean cuentas en Supabase.

## Qué está implementado

- Barra inferior: Calendario, Personas, botón central para escribir hoy, Explorar y Ajustes. Explorar agrupa chat, estadísticas e historias. Los borradores se conservan al cambiar de pestaña.
- Acceso con Apple nativo en iPhone, Google o correo y contraseña de la misma cuenta web; sesión segura en el dispositivo. Google vuelve a la app mediante un enlace propio y PKCE. Apple usa el botón nativo oficial y su token firmado con nonce; su validación final requiere la cuenta Apple Developer del propietario.
- Diario con calendario, borradores por fecha, edición, cancelación, guardado, estilización y análisis por las APIs existentes.
- Grabación visible antes del texto, tanto al leer como al editar, y transcripción explícita al borrador, con permiso de micrófono y límite de 10 minutos.
- Personas, búsqueda, recuerdos fechados, chat personal y chat por persona.
- Estadísticas con periodos, rachas, palabras/actividad, evolución de las cinco emociones, calendario, ritmo semanal, mapas de personas/conexiones, recuerdos compartidos, rankings paginados e informes explícitos con IA.
- Listas de historias, detalle, creación y respuestas guardadas en el diario.
- Plan y cuotas reales, sin avisos promocionales de PRO por cortesía, sugerencias, cierre de sesión y eliminación explícita de cuenta.

El backend debe incluir GET `/api/diary` y el contrato `expected_absent` de este cambio antes de guardar **nuevas** entradas desde móvil. El cliente bloquea esa operación en versiones anteriores para no sobrescribir entradas creadas desde otro dispositivo. Para trabajar contra el servidor local, configura `EXPO_PUBLIC_API_URL` con una dirección accesible desde el teléfono; `localhost` en el teléfono no apunta al Mac.

## Pendiente para igualar todas las funciones web

Quedan pendientes el acceso con Apple en Android/web, registro/recuperación dentro de la app, edición de personas, la exportación de frases como imagen, edición/cierre de historias, edición de perfil ni gestión de pagos móviles. Registro y recuperación abren los flujos web existentes. Los chats todavía muestran texto plano. Los borradores son de sesión: no sobreviven a cerrar la app o salir de la cuenta. No hay funcionamiento sin conexión.

No se ha publicado en tiendas ni configurado una cuenta de Expo/EAS. `eas.json` prepara perfiles de desarrollo, pruebas internas y producción, sin credenciales. Los identificadores `com.lumadiary.mobile` deben confirmarse antes de registrar las aplicaciones.

## Verificar

```sh
npm run mobile:check
npm run lint --workspace secondbrain-mobile
npm run mobile:test
npx playwright test --config playwright.mobile.config.ts
npm run export --workspace secondbrain-mobile
```

Las pruebas de vista previa utilizan Chrome con tamaños de iPhone y Android y datos ficticios. `MOBILE_WEBKIT=1` añade WebKit si está instalado. La exportación genera los paquetes JavaScript de las plataformas; no compila ni firma un binario nativo.

Para compilar e instalar localmente:

```sh
npm run mobile:ios
npm run mobile:android
```

iOS con SDK 58 requiere Xcode 26.4 o posterior y CocoaPods. La revisión actual detecta Xcode 27.1 y CocoaPods 1.16.2 funcionando, con la licencia aceptada. En Xcode 27, los simuladores se gestionan desde Device Hub.

Los módulos Expo de iOS se compilan desde sus fuentes mediante `expo-build-properties` (`ios.usePrecompiledModules: false`). La primera prueba nativa detectó una incompatibilidad de símbolos entre los binarios precompilados de ExpoFileSystem y ExpoModulesCore; no reactivar esos binarios sin comprobar una compilación y un arranque nativos. Esta configuración se aplica al regenerar `ios/`, sin modificar archivos generados a mano.

Verificado el 19 de octubre de 2026: compilación nativa Debug correcta, instalación y arranque nativos, seguido de la pantalla de inicio de sesión real en un iPhone 16 Pro simulado con iOS 18.5. El proyecto se abre en Xcode desde `ios/LumaDiary.xcworkspace` (archivo generado). Esto todavía no valida una cuenta real ni una instalación en un iPhone físico.

Si falla la activación automática de la ventana de Expo mediante System Events, arranca el servidor por separado:

```sh
npx expo start --dev-client --localhost --port 8084
```

Y abre la aplicación ya instalada con el identificador de tu simulador:

```sh
xcrun simctl launch --terminate-running-process <SIMULATOR_ID> com.lumadiary.mobile --initialUrl 'http://localhost:8084?__expo_disable_onboarding=1&__expo_disable_fab=1&__expo_disable_auto_launch=1'
```

Usa `localhost` con ese servidor: en este Mac escucha en `::1`, por lo que sustituirlo por `127.0.0.1` impide la conexión.

La pantalla de acceso se ha comprobado en el simulador; los flujos autenticados se prueban también con respuestas de red simuladas. La grabación, interrupciones, teclado, VoiceOver, cambio de cuenta y sincronización real siguen requiriendo pruebas específicas y dispositivos físicos. Android necesita su SDK y un emulador o dispositivo.

Las instrucciones de desarrollo están centralizadas en [.agents/skills](../.agents/skills/secondbrain-app/references/mobile-app.md). No versionar proyectos nativos generados, compilaciones ni configuración local.

## Acceso con Google

El botón «Continuar con Google» usa el proveedor ya configurado en Supabase y vuelve a `lumadiary://auth/callback` en iPhone/Android. La sesión y el verificador PKCE se guardan de forma segura. En la vista previa usa una ventana del navegador y vuelve a `/auth/callback` del mismo origen. Supabase debe permitir esos retornos exactos: el esquema nativo y localhost/127.0.0.1 en el puerto 8082 ya se han configurado y verificado. La aplicación se ha recompilado e instalado en el simulador de iPhone con el módulo necesario. Completar el acceso con una cuenta de Google real requiere que su titular elija la cuenta y termine la autenticación.

El proveedor Apple está activado en Supabase para el identificador nativo `com.lumadiary.mobile`; falta confirmar el registro de esa app, su capacidad y firma en Apple Developer, y completar una entrada con Apple en dispositivo real. No está configurado Apple OAuth para Android/web; ahí se muestran Google y correo/contraseña. El símbolo de Google usa el recurso oficial de Google, guardado en `assets/google-g.png`.
