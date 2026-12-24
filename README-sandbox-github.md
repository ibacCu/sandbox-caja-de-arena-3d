<div align="center">

<img src="docs/images/banner.jpg" alt="Sandbox Caja de Arena 3D — mundo vivo dentro de una caja de madera" width="100%">

# 🏖️ Sandbox Caja de Arena 3D

**Moldea la tierra, haz fluir el agua y mira cómo una pequeña banda humana evoluciona hasta convertirse en un reino.**

Un *sandbox de dios* para Android inspirado en las cajas de arena interactivas con Kinect de las ferias de ciencias: un mundo vivo dentro de una caja, visto desde arriba y ligeramente inclinado, donde tú decides si nace un río… o cae un meteorito.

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

> Arte promocional inspirado en el juego. Las capturas reales llegan pronto 📸

| | |
|---|---|
| <img src="docs/images/mundo-vivo.jpg" alt="Mundo vivo: aldea, río, volcán y montañas dentro de la caja" width="100%"> | <img src="docs/images/aldea-noche.jpg" alt="La aldea de noche con las casitas iluminando el suelo" width="100%"> |
| 🌋 Un mundo vivo: río, volcán, aldea y bandera capital | 🌙 De noche las casitas iluminan el suelo |
| <img src="docs/images/meteorito.jpg" alt="Meteorito cayendo sobre el lago y aventando el agua" width="100%"> | <img src="docs/images/captura-pendiente.jpg" alt="Espacio reservado para captura real del juego" width="100%"> |
| ☄️ El meteorito avienta el agua fuera del cráter | 📸 Captura real del juego: próximamente |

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
docs/images/            Banner y arte promocional
```

## 🗺️ Roadmap

- [ ] Capturas y video reales del juego en esta página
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
