<div align="center">

<img src="docs/images/banner.jpg" alt="Sandbox Caja de Arena 3D — mundo vivo dentro de una caja de madera" width="100%">

# 🏖️ Sandbox Caja de Arena 3D

**Moldea la tierra, haz fluir el agua y mira cómo una pequeña banda humana evoluciona hasta convertirse en un reino.**

Un *sandbox de dios* para Android inspirado en las cajas de arena interactivas con Kinect de las ferias de ciencias: un mundo vivo dentro de una caja, visto desde arriba y ligeramente inclinado, donde tú decides si nace un río… o cae un meteorito.

> 🎯 **Meta visual principal:** que el juego termine viéndose como el banner de arriba — la caja de madera inclinada, el mundo vivo y detallado dentro, la aldea junto al río, el volcán al fondo y esa luz cálida que lo baña todo. Es el sueño de Eduardo para este proyecto y la brújula de cada mejora visual: acercarnos a esa imagen paso a paso, sin fingirla.

[![Descargar APK](https://img.shields.io/badge/⬇️_Descargar-APK_v3.2-2ea44f?style=for-the-badge)](https://github.com/ibacCu/sandbox-caja-de-arena-3d/releases/latest)
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-blue?style=for-the-badge)](LICENSE)
[![Plataforma](https://img.shields.io/badge/Plataforma-Android-3ddc84?style=for-the-badge&logo=android&logoColor=white)](#-descargar-y-jugar)
[![Rust + WASM](https://img.shields.io/badge/Agua-Rust_+_WebAssembly-orange?style=for-the-badge&logo=rust&logoColor=white)](#-cómo-está-hecho)
[![Estrellas](https://img.shields.io/github/stars/ibacCu/sandbox-caja-de-arena-3d?style=for-the-badge&color=gold)](https://github.com/ibacCu/sandbox-caja-de-arena-3d/stargazers)

[Descargar](#-descargar-y-jugar) · [Características](#-características) · [Galería](#-galería) · [Controles](#-controles) · [Cómo está hecho](#-cómo-está-hecho) · [Roadmap](#-roadmap) · [Contribuir](#-contribuir)

</div>

---

## ⬇️ Descargar y jugar

1. Entra a la **[última Release](https://github.com/ibacCu/sandbox-caja-de-arena-3d/releases/latest)**.
2. Descarga **`Sandbox-Caja-de-Arena-3D-Rust-v3.2.apk`** (1.4 MB, sin anuncios ni compras).
3. Instálalo en tu Android y a crear mundos. 🌍

> ¿Prefieres ver el código primero? El juego también corre en el navegador: mira [Cómo está hecho](#-cómo-está-hecho).

## ✨ Características

| | |
|---|---|
| 🌍 **Mundos tipo mapamundi** | Continentes, océanos, ríos tallados, playas de arena, montañas con nieve solo en las cimas y **20 biomas/ecorregiones** que nacen distinto en cada mundo. |
| 💧 **Agua volumétrica de verdad** | Fluye cuesta abajo, llena huecos, forma lagos y cascadas, con corriente, espuma y erosión suave. Su núcleo de física está escrito en **Rust** compilado a WebAssembly. |
| 🧑‍🤝‍🧑 **Humanos con vida propia** | Cada quien tiene nombre, personalidad y un rol distinto: recolector, leñador, cazador, pescador, agricultor, constructor, guardia, herrero… Trabajan, cargan recursos y regresan a la capital. |
| 🏰 **4 etapas sociales** | Banda nómada → aldea agrícola → pueblo artesano → reino, con **30 creaciones 3D por etapa (120 en total)** que los humanos construyen poco a poco. |
| 🚩 **Tribus y bandera capital** | Ropita de colores, fogata central, casitas alrededor y territorio propio. Las tribus pueden hacerse amigas y comerciar… o declararse la guerra y conquistar la bandera enemiga. |
| 🌙 **Noches que iluminan** | Las casitas encienden sus ventanas y alumbran el suelo; la fauna se acerca a las fogatas y casi todos duermen. |
| ☄️ **Poderes de dios** | Bendición, volcán en erupción, terremoto que abre grietas, inundación desde el punto que tocas, bomba y **meteoritos de tres tamaños** que caen del cielo y avientan el agua fuera del cráter. |
| 🎮 **Menú tipo Minecraft** | Crea tu mundo con nombre, semilla, bioma, tamaño real (pequeño 144 / normal 192 / grande 256 celdas), hora del día, cantidad de vida, aldeas y modo pacífico 🕊️. Carga tus mundos guardados con su miniatura. |
| 📷 **Cámara tipo Google Earth** | Zoom e inclinación con dos dedos, giro de 180° y modo seguir para acompañar a un humano, una capital o un meteorito. |
| 🍂 **Detalles vivos** | Estaciones del año, senderos que se marcan al caminar, puentes, puertos de pesca, desastres encadenados y sonidos de agua, lluvia, viento y pájaros lejanos. |

### Las 4 etapas de tu civilización

| Etapa | Qué nace | Ejemplos de creaciones |
|---|---|---|
| 🔥 **Banda nómada** | Fogata, refugios y herramientas de piedra | Tienda de pieles, trampa para conejos, balsa de troncos, pintura rupestre |
| 🌽 **Aldea agrícola** | Casas de adobe, cultivos y riego | Milpa, canal de agua, granero, corral, mercado de trueque |
| 🔨 **Pueblo artesano** | Talleres, plaza y muralla baja | Herrería, panadería, acueducto, faro costero, biblioteca |
| 👑 **Reino** | Castillo, puerto y caminos reales | Palacio, universidad, observatorio, imprenta, astillero |

## 🖼️ Galería

> **Capturas reales del juego** tomadas en Android. Solo se recortó la interfaz y se ajustó levemente color/nitidez; el mundo no fue modificado ni regenerado con IA.

| | |
|---|---|
| <img src="docs/images/captura-1.jpg" alt="Captura real: mundo completo de noche con mares, volcán y aldeas iluminadas" width="100%"> | <img src="docs/images/captura-2.jpg" alt="Captura real: aldea con bandera capital, fogata, casitas y humanos trabajando" width="100%"> |
| 🌙 El mundo completo de noche: mares, volcán y aldeas iluminadas | 🚩 La aldea y su bandera capital |
| <img src="docs/images/captura-3.jpg" alt="Captura real: volcán en erupción junto al mar" width="100%"> | <img src="docs/images/captura-4.jpg" alt="Captura real: ríos, lagos y un volcán activo" width="100%"> |
| 🌋 Un volcán en erupción junto al mar | 💧 Ríos y lagos entre biomas |
| <img src="docs/images/captura-5.jpg" alt="Captura real: bosque, pinos nevados y una aldea" width="100%"> | <img src="docs/images/captura-6.jpg" alt="Captura real: caballos, una vaca, lobos y zorros en la pradera" width="100%"> |
| 🌲 Bosque y aldea entre pinos | 🐺 Fauna viviendo en la pradera |

## 🎮 Controles

| Gesto / botón | Qué hace |
|---|---|
| 👆 **Un dedo** | Pinta el material elegido; si lo dejas presionado, sigue generando sin límite |
| ✌️ **Dos dedos (pellizco)** | Zoom — nunca pinta por accidente |
| ✌️ **Dos dedos arriba/abajo** | Inclina la cámara, como Google Earth |
| ✌️ **Dos dedos girando** | Gira el mundo |
| 🔄 **Botón 180°** | Voltea la vista al otro lado |
| 🎯 **Seguir** | La cámara acompaña a la capital, un humano o un meteorito |
| ✋ **Mano** | Mueve el mapa y toca a un humano para ver su nombre, rol y actividad |
| 💧 **Cantidad** | Barra del 10% al 400%: menos o más material por toque |
| ⏸️ **Pausa** | Congela el tiempo (puedes seguir pintando) |

Las herramientas viven en seis categorías: **Terreno · Agua · Plantas · Vida · Aldea · Poderes**.

## 🛠️ Cómo está hecho

- **Render:** WebGL2 con shaders GLSL propios, sin librerías ni dependencias.
- **Simulación:** JavaScript — terreno, clima, vida, tribus y poderes.
- **Agua:** núcleo de física en **Rust** (`rust-water/`) compilado a WebAssembly, con motor JavaScript equivalente de respaldo.
- **Android:** la APK envuelve los assets en un WebView; el juego completo pesa ~1.4 MB.
- **Sonido:** bucles ambientales con fundido cruzado que se pausan solos al salir de la app.

### Probarlo en el navegador

```bash
git clone https://github.com/ibacCu/sandbox-caja-de-arena-3d.git
cd sandbox-caja-de-arena-3d/assets
python3 -m http.server 8000
# abre http://localhost:8000
```

### Recompilar el núcleo Rust (opcional)

```bash
cd rust-water
rustup target add wasm32-unknown-unknown
cargo build --release --target wasm32-unknown-unknown
# copia el .wasm resultante a assets/sandbox-rust.wasm
```

### Estructura del proyecto

```
assets/                 El juego completo (HTML, CSS, JS, shaders)
  index.html            Entrada
  sim.js                Simulación: terreno, vida, tribus, poderes
  renderer.js           Render WebGL2
  ui.js                 Interfaz y controles táctiles
  audio.js              Sonido ambiental
  terrain-world-v1.js   Generación de mundos y biomas
  water-volumetric-v1.8.js  Agua volumétrica (JS)
  rust-water.js         Puente con el núcleo Rust/WASM
  models-v1.3.js        Modelos 3D procedurales
  sfx/                  Sonidos (.ogg)
  source/               Fuentes Rust/WGSL de referencia
rust-water/             Núcleo de física del agua en Rust
docs/images/            Banner promocional y capturas reales
```

## 🗺️ Roadmap

- [ ] 🎯 **Objetivo visual principal: que el juego se vea como el banner** — caja de madera inclinada, mundo vivo detallado, aldea, río, volcán y luz cálida

- [x] Capturas reales del juego en esta página
- [ ] Video real del juego en esta página
- [x] Mundos en tamaños más compactos (pequeño / normal / grande; v3.2, lado normal a la mitad)
- [ ] Nubes volumétricas reales (nada de sprites 2D disfrazados)
- [ ] Navegación fluvial completa: canoas que viajan entre aldeas
- [ ] Más animales, plantas y ecosistemas
- [ ] Nuevas etapas sociales y creaciones por etapa
- [ ] Optimización: que caliente menos el teléfono sin verse peor
- [ ] Traducciones a otros idiomas

¿Tienes una idea mejor? [Abre un issue](https://github.com/ibacCu/sandbox-caja-de-arena-3d/issues) 💡

## 🤝 Contribuir

Este juego nació para seguir creciendo con ayuda de la comunidad. Lee [CONTRIBUTING.md](CONTRIBUTING.md) y elige tu forma de ayudar:

- 💡 **Ideas** — abre un *issue* contando qué agregarías.
- 🧑‍💻 **Código** — haz un *fork*, crea tu rama y manda un *pull request*.
- 🐛 **Errores** — cuéntanos qué hiciste, qué esperabas y qué pasó (una captura ayuda mucho).
- 📱 **Pruebas** — juega en tu teléfono y dinos qué se siente raro, lento o injusto.

La regla de oro del proyecto: **nada falso disfrazado** — si algo dice ser volumétrico, 3D o físico, tiene que serlo de verdad.

## 📜 Licencia

[MIT](LICENSE) — puedes usar, copiar, modificar y compartir el juego, incluso en tus propias versiones, conservando el aviso de copyright.

<div align="center">

**Hecho con 💚 para crear mundos — si te gustó, deja una ⭐**

</div>
