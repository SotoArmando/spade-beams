# Escuelas — Spade Beams

Contrato de este repositorio. El método está en [organizacion-aspectiva.md](organizacion-aspectiva.md). Aquí el aspecto se llama **escuela**, y la carpeta es la escuela.

Una feature (melodía, estelas, disparos, laboratorio, editor, sprites, halo) cruza varias escuelas. No abre una carpeta ni una escuela nueva. **Símbolos** es la escuela del nodo de Babylon: las mallas de un dibujo. No es el nombre de una feature.

`src/tipos/` no es escuela: son formas compartidas. `src/assets/` y `src/vite-env.d.ts` tampoco. Cualquier otro `.ts` vive en una de las ocho carpetas. `scripts/check-escuelas.mjs` lo exige en `npm run build`, y cuenta `import type` como dependencia.

## Nombres

En este repo se usan los de la izquierda. Los de la derecha son los del método.

| Escuela | En el método | Carpeta |
|---|---|---|
| **Matemática** | Transformación pura | `src/matematica/` |
| **Rutinas** | Infra | `src/rutinas/` |
| **Estado** | Estado | `src/estado/` |
| **Dominio** | Dominio | `src/dominio/` |
| **Ejecución** | Efectos | `src/ejecucion/` |
| **UI** | Presentación | `src/ui/` |
| **Símbolos** | Este repo. No está en los siete del método | `src/simbolos/` |
| **Orquestador** | Orquestador | `src/orquestador/` |

## Qué hace cada carpeta

| Escuela | Qué hay | Qué no hay |
|---|---|---|
| **Matemática** | `lerp`, `wrapLane`, `aabbOverlap`, `samplePath`, puntos de una estela, encajar un SVG importado, color de carril, serpenteo y curvas de tick | Babylon, `GAME_CONFIG`, reglas de la partida |
| **Rutinas** | Motor, escena, input, atlas, pacing, pools, router, disco, parsear SVG a trazos, validar JSON, medición de frames | Estado de la partida y la decisión de disparar |
| **Estado** | `GAME_CONFIG`, bindings, familias de tiro, de estela y de aura, dibujos de símbolo, nivel por defecto, partituras, mapa de paths, carriles | Fórmulas. `PathSystem` guarda rutas y no las muestrea |
| **Dominio** | Oleadas que dejan órdenes, el solape que cuenta como impacto, la compuerta del impulso | El `kill`, el spawn y el dibujo. No importa Símbolos |
| **Ejecución** | Mover la nave, el tren de disparos, el rastro de aura por eslabón, spawners, trenes enemigos, el paso de la serpiente, el tono | Mallas y materiales. `ShotTrain` no dibuja; expone `visual` |
| **UI** | Sprite de la nave, renderers, trail de luz (RawTexture), materiales, starfield, halo, roll, destello de nota, overlay | Matemática, Dominio y Ejecución. Recibe funciones ya hechas o lee poses ya calculadas |
| **Símbolos** | Las mallas de un dibujo: círculo, línea, estrella y trazo | Qué pieza se añade. Recibe las piezas y las dibuja |
| **Orquestador** | `main.ts`, cada `*App` y el laboratorio `/simbolos`, que lee el puntero y pide el dibujo | La fórmula del path y la regla del impacto, escritas ahí dentro |

## Flechas

```text
tipos        →  tipos

Matemática   →  Matemática, tipos

Rutinas      →  Matemática, Rutinas, tipos

Estado       →  Estado, tipos

Dominio      →  Matemática, Rutinas, Estado, tipos, Dominio

Ejecución    →  Matemática, Rutinas, Estado, tipos, Ejecución

UI           →  Rutinas, Estado, tipos, UI

Símbolos     →  Matemática, Rutinas, tipos, Símbolos

Orquestador  →  todas
```

Babylon puede entrar en Rutinas, UI, Símbolos y Orquestador. No entra en Matemática, Estado, Dominio, Ejecución ni tipos.

El orquestador inyecta la función pura (`samplePath`, `wrapLane`, el color de carril) o llama un método que ya trae el número (`ShotTrain.visual`, `EnemyTrain.headPoint`). UI no importa Matemática para conseguirlo. El laboratorio de símbolos lee el puntero y le pasa las piezas a Símbolos; Dominio no importa Símbolos.

## Test

Una unidad es **Matemática** si se describe solo como entrada → salida, sin el nombre del juego, sin la regla y sin un número de configuración.

Si hay que decir **cuándo** o **por qué** → **Dominio**.
Si **cambia la partida** (nace un tiro, muere un enemigo, se mueve la nave) → **Ejecución**.
Si **se muestra** → **UI**.
Si **lee reloj, puntero, disco, GPU o un buffer** → **Rutinas**.
Si **guarda config, flags o la fase** → **Estado**.
Si solo **ordena llamadas** → **Orquestador**.

### Desempate

| Caso | Escuela | Razón |
|---|---|---|
| `aabbOverlap` frente a `CollisionSystem.resolve` | Matemática el solape; Dominio la regla | El solape no sabe qué es un enemigo |
| El puerto de `resolve` | Dominio avisa; el orquestador llama a Ejecución | `kill` y `hit` ocurren en el momento del solape, para que el siguiente tiro del mismo frame vea la vida ya bajada |
| `samplePath` frente a `PathSystem` | Matemática la muestra; Estado el mapa | Guardar paths no es calcularlos |
| `ShotTrain` frente a `ShotRenderer` | Ejecución el tren; UI el dibujo | `visual` ya trae la pose. El renderer no importa el tren como módulo de Ejecución |
| `Player` frente a `PlayerSprite` | Ejecución el movimiento; UI el sprite | La nave ya no tiene malla |
| `WaveManager.drain` frente a `flushWaves` | Dominio la orden; Orquestador la cumple en Ejecución | La oleada no llama al spawner |
| `GAME_CONFIG` y `shotFamily` | Estado | Son la config efectiva, no la política |

## Flujo: un disparo que hace blanco

```text
Orquestador (GameManager.update)
  → Rutinas: puntero a mundo, isFiring
  → Ejecución: Player.update, ShotTrain.update
  → Dominio: WaveManager.see + update, y deja órdenes
  → Orquestador: flushWaves las cumple en EnemyManager
  → Ejecución: EnemyManager.update
  → UI: EnemyRenderer.advance, en el mismo tick de lógica
  → Dominio: CollisionSystem.resolve
       └→ Matemática: aabbOverlap
       └→ puerto, al momento: ShotTrain.kill y EnemyTrain.hit
  → Orquestador: suma score solo si el golpe mató; pierde o gana la partida
  → UI, en render: PlayerSprite, ShotRenderer y EnemyRenderer muestran la pose ya decidida
```

## Confusiones que este contrato cierra

- **Melodía, estelas, disparos, laboratorio, editor, sprites y halo no son escuelas.** Son features repartidas en las carpetas. Símbolos es la escuela del nodo, no el nombre de una feature.
- **La carpeta es la escuela.** No hay una segunda lista que diga que un archivo de `src/dominio/` es en realidad Ejecución.
- **Dibujar no es ejecutar.** Un renderer no decide el disparo. Símbolos no decide el trazo.
- **Calcular no es decidir.** `samplePath` y `aabbOverlap` no saben de oleadas. `pieceHits` solo dice si un punto cae sobre una pieza.
- **Entre nosotros los nombres son los de la tabla.** “Efectos”, “infra” o “presentación” se traducen a Ejecución, Rutinas y UI antes de señalar un archivo.

## Checklist

- [ ] El archivo nuevo está en la carpeta de su escuela y abre con `/** Escuela: … */`.
- [ ] Matemática no llama a Babylon, al reloj, al input ni a `GAME_CONFIG`.
- [ ] Estado no llama a Matemática. Rutinas no llama a Estado.
- [ ] Dominio deja una orden, un puerto o una pose. No importa Ejecución, UI ni Símbolos.
- [ ] Ejecución no importa UI, Dominio ni Babylon.
- [ ] UI no importa Matemática, Dominio ni Ejecución.
- [ ] Símbolos no decide el trazo. Recibe las piezas y las dibuja.
- [ ] Una feature no abre carpeta. Símbolos es la escuela del nodo de Babylon.
