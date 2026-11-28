# 💣 BOMBAZO! — la fiesta explosiva de los Frijolitos

Party game de bombas online para **1 a 8 jugadores**, con salas privadas, bots, monstruos,
personalización y progreso. Original: personajes, mapas, monstruos y mecánicas propias.

## Arrancar en tu ordenador

Necesitas Node.js 18 o superior.

```bash
npm install
```

```bash
npm start
```

Abre `http://localhost:3000`. El servidor también imprime la dirección para jugar desde otros
dispositivos de tu misma wifi (por ejemplo `http://192.168.1.40:3000`).

Tests:

```bash
npm test
```

```bash
node test/net.js
```

`npm test` simula partidas enteras con 6 bots en todos los mapas, modos y tamaños. `test/net.js`
levanta el servidor, conecta clientes WebSocket reales y comprueba que la predicción del cliente
coincide con el servidor.

## Límites del servidor

Para no abusar del plan gratuito, el servidor tiene límites que se cambian con variables de entorno
(en Render: tu servicio → **Environment**):

| Variable | Por defecto | Qué hace |
|---|---|---|
| `MAX_ROOMS` | 5 | Salas a la vez. Con el servidor lleno no se pueden crear más, pero sí unirse a las existentes |
| `MAX_CONN_PER_IP` | 12 | Conexiones desde la misma IP (varios amigos en la misma casa comparten IP) |
| `ROOM_IDLE_MIN` | 30 | Minutos sin actividad antes de cerrar una sala que no está jugando |

La portada muestra cuántas salas hay en uso; `/status` lo devuelve en JSON y `/version` la build desplegada.
Para la prueba de carga contra Render sube `MAX_ROOMS` y `MAX_CONN_PER_IP` temporalmente.

## Prueba de carga

Simula salas llenas de jugadores contra un servidor real (local o Render) y mide cuándo empieza a sufrir:

```bash
npm run load -- --url https://tu-juego.onrender.com
```

Añade una sala de jugadores falsos (6 por defecto, `--per 8` para salas de 8) cada 30 s (hasta 10) y, en cada escalón, mide las actualizaciones por
segundo que llegan (deben ser 30), los tirones de más de 100 ms y el ping. Se para sola cuando el servidor
deja de ir fluido. Opciones: `--max 10` (salas), `--step 30` (segundos por escalón), `--size big`.

Referencia en local (Apple M2 Pro): 30 salas / 180 jugadores fluidos usando ~28 % de un núcleo
(≈1 % de núcleo por sala). Ojo: la prueba consume tráfico de tu cuota de Render mientras dura.

## Jugar con amigos por internet (gratis)

### Opción A — al momento, sin desplegar nada
Con el servidor arrancado, abre un túnel público gratuito de Cloudflare (no pide cuenta):

```bash
npx cloudflared tunnel --url http://localhost:3000
```

Te da una URL `https://algo.trycloudflare.com`: pásasela a tus amigos. Funciona mientras tu
ordenador esté encendido.

### Opción B — permanente en Render (plan gratuito)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/DevelTwist/bombazo-multiplayer)

1. Pulsa el botón de arriba (o en [render.com](https://render.com): **New → Blueprint** y elige
   `DevelTwist/bombazo-multiplayer`). Render lee `render.yaml` y lo configura solo.
2. En un par de minutos tendrás `https://bombazo-xxxx.onrender.com`.
3. Cada `git push` a `main` vuelve a desplegar automáticamente.

En el plan gratuito el servidor se duerme tras 15 minutos sin uso: la primera visita tarda
~1 minuto en despertarlo (la portada lo avisa). Después va fluido.

### ¿Y Supabase?
Para el tiempo real **no lo recomiendo**: su Realtime gratuito tiene topes de mensajes por segundo y
por mes, y una partida de 6 personas a 30 actualizaciones por segundo los supera enseguida. Además
no hay un servidor que haga de árbitro, así que cada navegador tendría que fiarse de los demás
(trampas y desincronizaciones). Donde sí encaja muy bien es como **siguiente paso**: cuentas,
progreso guardado en la nube y una clasificación global.

## Cómo se juega

| Acción | Teclado | Mando Xbox | Mando PS4/PS5 | Mando Pro de Switch | Móvil |
|---|---|---|---|---|---|
| Moverse | WASD / flechas | Stick o cruceta | Stick o cruceta | Stick o cruceta | Joystick |
| Bomba | Espacio / J | A | ✕ | B (botón de abajo) | 💣 |
| Especial | E / K / Shift | B / X / Y | ○ / □ / △ | A / Y / X | ⚡ |
| Emotes | 1–6 | LB RB LT RT | L1 R1 L2 R2 | L R ZL ZR | — |

En la sala, con mando: botón de abajo (**A/✕/B**) = listo (o añadir bot si eres el anfitrión), **Start/Options/+** = empezar.
Los mandos se reconocen por la API estándar del navegador (Chrome, Edge y Safari). La vibración funciona con Xbox y
PlayStation; con mandos de Switch los navegadores normalmente no la permiten.
El mando vibra con las explosiones cercanas, al coger objetos y al morir.

### Modos
- **⚔️ Todos contra todos** — el último en pie gana la ronda. A los 2 minutos (2:30 en mapa grande)
  empieza la *muerte súbita*: llueven regalos explosivos.
- **🤝 Cazamonstruos** — cooperativo por oleadas. Si mueres, resucitas al acabar la oleada. La última
  trae al **Rey Petardo**. El fuego amigo existe.

### Duración de la ronda y muerte súbita
- **Duración:** Auto (2:00 en mapa normal, 2:30 en grande, 3:00 en extra grande), 1:30, 2:00, 3:00 o 4:00.
- **Muerte súbita** (Todos contra todos): al acabarse el tiempo llueven regalos explosivos cada vez más rápido y
  apuntando a los vivos. Si se desactiva, al acabarse el tiempo termina la ronda: gana quien quede solo; si no, empate.

### Tamaño del mapa
- **Auto** (por defecto): 17×13 hasta 4 jugadores, **21×15 con 5 o 6 y 25×17 con 7 u 8**.
- También se puede forzar Normal o Grande desde la sala.

### Dificultad y monstruos
El número de monstruos depende de la dificultad **y** de cuántos jugadores haya:

| Dificultad | Versus 2 / 4 / 6 jugadores | Cooperativo (4 jug.) 1ª → 5ª oleada | Extras |
|---|---|---|---|
| 😌 Fácil | 2 / 2 / 3 | 2 → 7 | Monstruos más lentos |
| 🙂 Normal | 3 / 4 / 6 | 4 → 12 | — |
| 😤 Difícil | 4 / 6 / 8 | 6 → 18 | +Petarderos, más rápidos, refuerzos cada 25 s |
| 💀 Pesadilla | 6 / 9 / 12 | 9 → 22 | +Petarderos y Espectros, +1 vida, refuerzos cada 14 s |

La vida del jefe también escala con jugadores y dificultad.

### Salas
Cada sala tiene un **código de 6 números** (fácil de dictar). El anfitrión elige modo, mapa, dificultad,
equipos, ruleta, cantidad de objetos y **qué objetos y maldiciones pueden salir** (con atajos
Todos / Clásico / Ninguno).

### Equipos
En versus y Pintabombas se puede jugar por equipos, y los repartos dependen de cuántos seáis
(siempre al menos 2 por equipo):

| Jugadores | Equipos posibles |
|---|---|
| 1–2 | ninguno |
| 3, 4, 5, 7 | 2 |
| 6 | 2 (3 contra 3) o 3 (de 2) |
| 8 | 2 (4 contra 4) o 4 (de 2) |

Si alguien entra o sale y el reparto deja de tener sentido, la sala lo ajusta sola y lo avisa en el chat.
Se reparten solos y cada uno puede cambiarse de
equipo con un clic en su ficha. No hay fuego amigo entre compañeros (tu propia bomba sí te daña) y los
fantasmas no asustan a su equipo. Gana el último equipo con alguien en pie.

### Ruleta de ronda
Cada ronda puede traer una sorpresa: Bombas gigantes, Turbo, Pista de hielo, Lluvia de regalos,
Mecha corta, Fútbol bomba (todos con patada) o Apagón (solo ves lo que tienes cerca).

### Mecánicas propias
- 🥔 **Patata caliente**: maldición que explota a los 8 s; pásasela a otro tocándole.
- 🧈 **Pies de mantequilla**: maldición que te hace resbalar como en hielo en todo el mapa.
- 🧤 **Guante**: especial que lanza tu bomba 3 casillas por encima de muros y cajas.
- 👻 **Fantasmas vengativos**: al morir sigues jugando; si tocas a un vivo le das un susto
  (controles invertidos o lentitud). El asustado queda inmune 7 s y, cuantos más fantasmas hay,
  más tardan en recargar. **Una explosión o un escudo espantan al fantasma** a una esquina del mapa.
- 💀 **Maldiciones contagiosas**: pásaselas a otro tocándole.
- 🍌 **Cáscaras de plátano**: quien las pisa sale patinando sin control.
- 🦵 **Patada**: las bombas pateadas atraviesan portales y viajan en cintas.
- 💥 Al morir sueltas parte de tus objetos por el mapa.
- Premios de final de partida: *Kamikaze oficial*, *Francotirador*, *Fantasma pesado*…

### Mapas
🌳 Patio de Recreo · 🧊 Glaciar Resbalín (hielo) · 🏭 Fábrica Loca (cintas) ·
🌋 Volcán Cosquillas (grietas de lava) · 🌀 Jardín Cuántico (portales y hierba alta para esconderse) ·
⛵ Barco Pirata (cada pocos segundos se inclina y todas las bombas ruedan).

### Monstruos
Chispa · Tragón (se come tus bombas y al tercero eructa una explosión) · Espectro (atraviesa
cajas) · Topo (asoma junto a ti) · Petardero (pone bombas) · Rey Petardo (jefe).

### Progreso
Se gana experiencia en cada partida y al subir de nivel se desbloquean colores, sombreros, caras,
aspectos de bomba y títulos. El perfil se guarda en el navegador (`localStorage`).

## Arquitectura

```
server/index.js    HTTP (archivos estáticos) + WebSocket en el mismo puerto
server/rooms.js    salas, anfitrión, ajustes, bots, chat
server/game.js     simulación autoritativa a 30 ticks/s
server/bot.js      IA de bots (mapa de peligro + BFS con tiempos)
shared/            constantes, mapas y movimiento (los usan servidor y cliente)
public/js/         cliente: render en canvas, predicción, audio sintetizado, mando y táctil
public/js/icons.js iconos propios dibujados por código (objetos, HUD, emotes, menús)
```

Todo el arte está dibujado por código, sin imágenes externas: personajes, monstruos, bombas,
mapas e iconos de la interfaz. Así el juego pesa muy poco y todo comparte el mismo estilo.

El servidor es la única verdad; los clientes mandan solo sus entradas. Cada cliente predice su
propio movimiento con el mismo código que el servidor (error medido: 0) e interpola a los demás.
Cada jugador recibe ~20 KB/s.
