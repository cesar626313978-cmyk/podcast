# Especificación Técnica y de Diseño: AudioCar Podcasts (Aplicación Gemela)

## 1. Visión General y Filosofía (Coste 0 / Sin Base de Datos)
**AudioCar Podcasts** es una aplicación web progresiva (PWA) independiente diseñada como **aplicación gemela** de *AudioCar Drive*, *AudioCar Radio* y *MonoStream*. Está optimizada para pantallas de coche (navegador Chromium de Tesla / Android Auto), tablets en horizontal y **teléfonos móviles** (en vertical y horizontal).

* **Arquitectura sin base de datos y coste 0:** No utiliza cuentas de usuario ni bases de datos externas. Todo el estado (suscripciones, progreso, cola de reproducción y ajustes) se guarda en `localStorage` del navegador, con soporte de copias de seguridad mediante archivos **OPML**.
* **Despliegue independiente:** Vive en su propio repositorio de GitHub y proyecto de Vercel (`audiocar-podcasts.vercel.app`) y se integra bajo el dominio principal (`audio-car.es/podcasts`) mediante *rewrites* en `vercel.json` desde **AudioCar Hub**.

---

## 2. Stack Tecnológico
* **Frontend:** React (Vite) + TypeScript (o JavaScript moderno).
* **Estilos:** Tailwind CSS.
* **Tipografía:**
  * Interfaz y títulos: `Plus Jakarta Sans` (Google Fonts).
  * Datos numéricos, tiempos, duración restante y velocidad: `JetBrains Mono` (Google Fonts).
* **Iconografía:** `lucide-react` (trazo limpio y legible en movimiento).
* **Backend (Proxy RSS sin estado):** Vercel Serverless Function (`/api/rss.js`) con Node.js para leer feeds XML sin bloqueos CORS (coste 0 dentro del plan Hobby de Vercel).
* **API de Búsqueda:** iTunes Search API (pública, gratuita, sin API Key).
* **Persistencia:** 100% `localStorage` + Importación/Exportación OPML.

---

## 3. Sistema de Diseño: Modern Automotive
La app comparte exactamente la misma identidad visual y sensación táctil que el resto del ecosistema AudioCar.

### Paleta de Colores y Modo Día/Noche Automático
* **Detección automática:** Soporte nativo para `prefers-color-scheme` (Modo Día / Modo Noche automático según la pantalla del coche o del teléfono), más un botón manual rápido en la cabecera (`Auto / Día / Noche`).
* **Modo Noche (Conducción nocturna):**
  * Fondo principal: `#121316` (Antracita profundo)
  * Tarjetas y superficies elevadas: `#1C1E22` (Grafito satinado)
  * Bordes sutiles: `#2A2D34`
  * Acento instrumental: `#4DA8FF` (Azul eléctrico)
  * Texto principal: `#F3F4F6` | Texto secundario: `#9CA3AF`
* **Modo Día (Alta visibilidad bajo luz solar directa):**
  * Fondo principal: `#F2F4F7`
  * Tarjetas y superficies: `#FFFFFF`
  * Bordes: `#D1D5DB`
  * Acento instrumental: `#0066CC` / `#4DA8FF`
  * Texto principal: `#111827` | Texto secundario: `#4B5563`

---

## 4. Arquitectura de Layout y Adaptación Responsive (Coche, Tablet y Teléfono)
La pantalla se divide siempre en **tres zonas fijas** para evitar saltos visuales y asegurar que el reproductor nunca tape el contenido:

1. **Cabecera Fija (Header):**
   * Botón izquierdo de retorno rápido al lanzador: **"← Hub"** (ejecuta `window.location.href = '/'` para liberar el audio y volver a AudioCar Hub).
   * Pestañas de navegación principal: `Novedades`, `Mis Podcasts`, `Buscar` y acceso rápido a `Cola` (con contador de episodios pendientes).
   * Botón de cambio de tema (`Auto / Día / Noche`) y acceso discreto a ajustes (OPML).
2. **Cuerpo Central con Scroll:**
   * Contiene el bloque de "Continuar escuchando", listas de episodios, cuadrícula de podcasts o buscador.
   * **Margen inferior de seguridad (`padding-bottom`):** Reserva siempre el espacio exacto de la altura del reproductor inferior para que la última tarjeta nunca quede oculta.
3. **Reproductor Inferior Fijo (Sticky Player):**
   * Siempre visible en la parte inferior cuando hay un episodio activo, con botón para expandir a **Modo Pantalla Completa**.

### Adaptación Específica por Dispositivo
* **Pantalla de Coche (Tesla / Pantalla ancha) y Tablet Horizontal:**
  * Cuadrícula de 3 a 5 columnas para carátulas de podcasts.
  * Cabecera en una sola fila con pestañas amplias.
  * Botones táctiles grandes (`mínimo 56px x 56px`, controles de audio de `64px` a `80px`).
  * Reproductor inferior horizontal con carátula, título, **espectro de audio integrado**, barra de progreso y controles (`-15s`, `Play/Pausa`, `+30s`, velocidad, cola).
* **Teléfono Móvil (Vertical / Portrait):**
  * Diseño 100% adaptable sin desbordamientos horizontales (`overflow-x-hidden`).
  * Cabecera compacta: arriba `← Hub` + tema/ajustes; debajo barra de pestañas táctil con iconos claros y texto legible.
  * Lista de episodios en 1 columna y cuadrícula de "Mis Podcasts" en 2 columnas.
  * **Mini-reproductor móvil:** Compacto en la parte inferior con carátula, título, mini-espectro animado y botón `Play/Pausa`. Al tocarlo se abre el **Reproductor a Pantalla Completa** adaptado al pulgar (carátula grande, espectro ancho, barra de progreso gruesa, controles grandes, temporizador de apagado y notas del episodio).
  * Respetar `env(safe-area-inset-bottom)` para no solaparse con la barra de gestos de iOS/Android.

---

## 5. Reproductor con Espectro de Audio y Controles de Tesla

### A. Visualizador de Espectro (Audio Spectrum)
* Componente `<AudioSpectrum />` basado en `<canvas>` con barras estilizadas en el azul instrumental (`#4DA8FF`) y degradado sutil, coherente con el estilo de AudioCar.
* **Estrategia anti-bloqueo CORS (CRÍTICO para podcasts):**
  1. Reproducir siempre el audio mediante `<audio>` HTML5 nativo (sin forzar `crossOrigin` si el servidor lo rechaza) para garantizar que el podcast **suene siempre en el 100% de los casos**.
  2. Si el stream permite análisis CORS, conectar el `AnalyserNode` de Web Audio API para mover las barras con las frecuencias reales.
  3. **Fallback automático transparente:** Si el servidor del podcast bloquea CORS, `<AudioSpectrum />` cambia automáticamente a una **animación reactiva suave sincronizada con el estado de reproducción** (activa al sonar, en reposo al pausar), manteniendo la estética visual intacta sin romper jamás el audio.

### B. Controles Específicos de Podcast y Volante (Tesla / Media Session API)
* **Saltos asimétricos:** Botones grandes de **-15s** (retroceder una frase) y **+30s** (saltar intros o anuncios).
* **Velocidad de reproducción:** Selector cíclico rápido (`1.0x`, `1.25x`, `1.5x`, `1.75x`, `2.0x`) manteniendo el tono natural de la voz.
* **Temporizador de apagado (Sleep Timer):** Pensado especialmente para uso en móvil (`Desactivado`, `15 min`, `30 min`, `45 min`, `Al terminar el episodio`).
* **Media Session API (`navigator.mediaSession`):**
  * Actualiza `metadata` con título del episodio, nombre del podcast y carátula.
  * Mapea `play`, `pause`, `seekbackward` (-15s) y `seekforward` (+30s).
  * Mapea `previoustrack` a **-15s** y `nexttrack` a **+30s** para que los clics laterales de la rueda izquierda del volante del Tesla sirvan para saltar hacia atrás o adelante en el episodio.
* **Resiliencia en ruta:** Si el audio se corta en un túnel (`stalled` / `error`), muestra un indicador discreto de reconexión y reanuda automáticamente en el último segundo guardado.

---

## 6. Funcionalidades Completas de Gestión de Podcasts

### A. Actualización Automática y Bandeja de Novedades
* **Auto-refresco inteligente:** Al abrir la app, comprueba la última hora de actualización. Si han pasado más de **20 minutos**, consulta en paralelo los RSS de todos los podcasts seguidos en segundo plano (sin bloquear la interfaz) y actualiza la caché local. También incluye un botón manual de "Actualizar".
* **Bloque "Continuar escuchando":** Fijado en la parte superior de `Novedades` con los episodios empezados, mostrando barra de progreso y tiempo restante real en fuente `JetBrains Mono` (ej. `Quedan 14 min`).
* **Bandeja unificada:** Lista cronológica con los últimos episodios de todos los podcasts seguidos mezclados por fecha de publicación.
* **Indicador de no escuchado:** Punto azul instrumental (`#4DA8FF`) en los episodios nuevos.
* **Filtro limpio:** Interruptor rápido **"Solo sin escuchar"** para ocultar automáticamente los episodios ya terminados.

### B. Cola de Reproducción ("A continuación")
* Botón rápido **`+ Cola`** en cada tarjeta de episodio para añadirlo a la lista de reproducción de viaje.
* **Reproducción continua sin manos:** Al terminar un episodio, la app lo marca como completado y **arranca automáticamente el siguiente episodio de la cola** sin intervención del conductor.
* Panel de cola sencillo que permite ver los siguientes episodios, eliminar elementos o reordenar (subir/bajar con botones grandes aptos para coche).

### C. Memoria Inteligente y Auto-completado
* Guardado automático del progreso cada **5 segundos** y al pausar.
* **Auto-completado:** Cuando un episodio alcanza el **95%** de su duración (o le quedan menos de 30 segundos), se marca automáticamente como escuchado y sale de "Continuar escuchando".
* Opción manual para marcar/desmarcar un episodio como escuchado.

### D. Notas del Episodio y Capítulos Interactivos
* Botón discreto de **"Notas / Info"** en el reproductor expandido y en cada episodio para leer la descripción limpia (sanitizada de HTML peligroso).
* **Detección automática de marcas de tiempo:** Un analizador regex detecta automáticamente marcas como `12:45` o `1:05:20` dentro de la descripción y las convierte en botones interactivos que saltan directamente a ese minuto del audio.

### E. Buscador (iTunes API), RSS Manual y Copias OPML
* **Buscador:** Búsqueda con *debounce* de 400ms contra:
  `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=15&term={QUERY}`
  Muestra carátula (`artworkUrl600`), título, autor y botón grande **"Seguir" / "Siguiendo"**.
* **RSS Manual:** Campo para pegar directamente cualquier URL de feed RSS (ideal para feeds de iVoox o independientes).
* **Importar / Exportar OPML:** En el menú de ajustes, botones para:
  * **Exportar OPML:** Genera y descarga un archivo `audiocar_podcasts.opml` estándar con todas las suscripciones como copia de seguridad.
  * **Importar OPML:** Permite subir un archivo `.opml` de cualquier otra app de podcasts para importar todas las suscripciones de golpe.

---

## 7. Estructura de Persistencia Local (`localStorage`)
* `audiocar_podcasts_subs`: Lista de podcasts seguidos (`id`, `title`, `author`, `artwork`, `feedUrl`).
* `audiocar_podcasts_episodes_cache`: Caché local de episodios descargados y `lastFetchedAt` (timestamp para el auto-refresco cada 20 min).
* `audiocar_podcasts_progress`: Mapa por `episodeId` con `{ position, duration, completed, updatedAt }`.
* `audiocar_podcasts_queue`: Array ordenado de episodios en la cola "A continuación".
* `audiocar_podcasts_settings`: Preferencias locales (`theme`, `playbackRate`, `hideCompleted`).

---

## 8. Proxy RSS en Vercel (`/api/rss.js`)
Para evitar bloqueos CORS al leer los XML de los podcasts manteniendo coste 0:
* **Endpoint:** `GET /api/rss?url=https://...`
* **Proceso:** Valida que la URL sea HTTP/HTTPS, descarga el XML con un `User-Agent` estándar (`AudioCar-Podcasts/1.0`), lo parsea con `fast-xml-parser` o `rss-parser` y devuelve los 30 episodios más recientes en JSON limpio (título, fecha, duración, URL de audio, descripción y carátula).
* **Cabeceras:**
  * `Access-Control-Allow-Origin: *`
  * `Cache-Control: s-maxage=900, stale-while-revalidate=3600` (aprovecha la caché Edge de Vercel para respuestas instantáneas).

---

## 9. Configuración Obligatoria de Despliegue (Evitar Pantalla en Blanco)
Para que el módulo funcione tanto en su URL directa de Vercel como enrutado bajo `audio-car.es/podcasts`:

1. **`vite.config.js`:**
   Configurar explícitamente la ruta base para evitar errores de tipo MIME al cargar los scripts y estilos tras el *rewrite*:
   ```js
   export default defineConfig({
     base: '/podcasts/',
     plugins: [react()],
   });
   ```
2. **`vercel.json` (dentro del proyecto de podcasts):**
   Asegurar que las peticiones a `/api/rss` lleguen a la función serverless y el resto resuelva a `index.html`.
3. **Navegación al Hub:**
   El botón `← Hub` ejecuta `window.location.href = '/'` (navegación dura) para salir del contexto de `/podcasts/` y regresar limpiamente al lanzador principal.