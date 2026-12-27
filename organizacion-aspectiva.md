# Organización aspectiva

Concepto agnóstico para partir el código en aspectos y obtener dos niveles de comprensividad. Sirve en cualquier producto (servicio, CLI, juego, asesor). La plantilla del final se copia a otro repositorio y se rellena con sus nombres.

En este repositorio el aspecto se llama **escuela**. La instancia ya rellena es [escuelas.md](escuelas.md).

---

## Términos

| Término | Significado |
|---|---|
| **Aspecto** | Corte estable de responsabilidad. Cada unidad de código tiene un aspecto principal. |
| **Agnóstico** | El método no depende del producto. El contrato de cada proyecto instancia los nombres de módulo. |
| **Nivel alto** | Explicar el sistema sin abrir una función: qué aspectos hay, quién depende de quién, y un flujo de punta a punta. |
| **Nivel básico** | Colocar una función nueva en un solo aspecto y rechazar una dependencia prohibida. |
| **Contrato del proyecto** | Documento que fija módulos, dependencias y el mapeo del código vivo. Aquí: [escuelas.md](escuelas.md). |

Una feature cruza varios aspectos. No crea un aspecto nuevo por cada nombre de producto.

---

## Nivel alto de comprensividad

Alguien nuevo puede dibujar el sistema en una página.

```text
┌─────────────────────────────────────────────────────────────┐
│  ORQUESTADOR                                                │
│  secuencia · cableado · cuándo llamar qué                   │
└───────────────┬─────────────────────────────────────────────┘
                │ compone
    ┌───────────┼───────────┬──────────────┐
    ▼           ▼           ▼              ▼
 DOMINIO     EFECTOS      ESTADO     PRESENTACIÓN
 (política)  (cambia el   (config    (muestra lo
              mundo)       efectiva)  ya decidido)
    │           │              ▲
    └─────┬─────┘              │ lee
          ▼                    │
 TRANSFORMACIÓN PURA        INFRA
 (entrada → salida)     (reloj, red, disco,
                         buffers, API del entorno)
```

### Dependencias (un solo sentido)

```text
Transformación pura  →  nada externo (solo otras funciones puras)

Infra                →  Transformación pura

Dominio              →  Transformación pura, Infra, Estado (solo lectura de config efectiva)

Efectos              →  Transformación pura, Infra, Estado

Presentación         →  Estado, Infra (lectura de métricas para mostrar)

Orquestador          →  todos (único lugar que une el flujo completo)
```

El orquestador compone Dominio, Efectos, Estado y Presentación. Dominio y Efectos usan Transformación pura e Infra. Presentación solo lee estado ya calculado. Transformación pura no llama a nada externo.

### Flujo de datos

Una acción del producto, de punta a punta:

```text
Orquestador
  → Infra: leer el mundo (muestra, petición, archivo, tick)
  → Dominio: reconocer que una regla aplica
       └→ Transformación pura: calcular magnitudes
       └→ Dominio: elegir la política (variante, umbral, compuerta)
  → Efectos: construir el comando y producirlo
  → Presentación: reflejar lo ya decidido
  → Estado: guardar flags y config efectiva para el ciclo siguiente
```

---

## Nivel básico de comprensividad

Una unidad va a **Transformación pura** si puedes describirla solo con una fórmula o una transformación de entrada a salida, sin mencionar el nombre del producto, la regla de negocio ni un parámetro de configuración.

| Si necesitas… | Aspecto |
|---|---|
| Solo la transformación, sin “cuándo” ni “por qué” | **Transformación pura** |
| Leer reloj, red, disco, buffers o la API del entorno | **Infra** |
| Decidir cuándo y por qué aplica una regla del producto | **Dominio** |
| Producir el efecto que cambia el mundo (comando, orden, escritura que compromete) | **Efectos** |
| Guardar config efectiva, flags o colas | **Estado** |
| Mostrar lo ya decidido | **Presentación** |
| Solo ordenar llamadas y cablear módulos | **Orquestador** |

### Desempate

| Caso | Aspecto | Razón |
|---|---|---|
| Combina dos políticas y una fórmula | Dominio (o helper del Orquestador si solo une pasos ya clasificados) | Combinar política no es una transformación pura |
| Calcula, valida contra el entorno y emite el comando | Efectos; la fórmula interna vive en Transformación pura | Orquestar un efecto sigue siendo Efectos |
| Pinta una métrica ya calculada | Presentación | Mostrar no decide |
| Una magnitud (fórmula) y una compuerta que la usa | Transformación pura + Dominio | Separar el cálculo del gate |

### Prohibido

- Transformación pura que lea el entorno, emita un efecto o nombre una regla del producto.
- Dominio que produzca el efecto final. Lo delega a Efectos.
- Presentación que decida si la acción procede.
- Duplicar en Dominio una transformación que ya existe en Transformación pura.

---

## Cómo aplicarlo en otro proyecto

1. Nombrar los siete aspectos antes de la primera feature grande.
2. Fijar las dependencias en un solo sentido y escribirlas una vez.
3. Dejar el test de clasificación en una frase por aspecto.
4. Añadir un flujo de datos de una acción real del producto.
5. Fijar el layout: un módulo principal por aspecto.
6. Añadir el checklist de revisión.
7. El contrato del proyecto instancia los nombres de archivo. En este repo eso es [escuelas.md](escuelas.md).

### Si el código ya es un monolito

Extraer en este orden. Cada paso deja el comportamiento observable igual.

1. **Transformación pura** — fórmulas y ratios, sin entorno.
2. **Infra y Efectos** — lectura del mundo, y el módulo que emite comandos.
3. **Dominio** — un flujo de política a la vez.
4. **Presentación** — al final; solo refleja.
5. **Orquestador** — reducido a secuencia y cableado.

Si el código contradice el contrato, se actualiza el contrato o se revierte el código. Los dos describen el mismo corte.

---

## Plantilla para copiar

Alias con este repo, para que los nombres no diverjan: **Transformación pura = Matemática, Infra = Rutinas, Efectos = Ejecución, Presentación = UI**. Dominio, Estado y Orquestador conservan el nombre. Instancia rellena: [escuelas.md](escuelas.md).

El bloque siguiente es autónomo. Sustituye `<Proyecto>` y los nombres de archivo.

---

# Aspectos — `<Proyecto>`

Contrato de separación. Cada unidad de código pertenece a **un aspecto principal** y respeta las **dependencias permitidas**.

## Los siete aspectos

```text
┌─────────────────────────────────────────────────────────────┐
│  ORQUESTADOR                                                │
│  secuencia · cableado · cuándo llamar qué                   │
└───────────────┬─────────────────────────────────────────────┘
                │ compone
    ┌───────────┼───────────┬──────────────┐
    ▼           ▼           ▼              ▼
 DOMINIO     EFECTOS      ESTADO     PRESENTACIÓN
    │           │
    └─────┬─────┘
          ▼
 TRANSFORMACIÓN PURA        INFRA
```

| Aspecto | Qué contiene | Qué no contiene |
|---|---|---|
| **Transformación pura** | Fórmulas, ratios, agregaciones, transformaciones entrada→salida | Lectura del entorno, efectos, nombres de reglas del producto, parámetros de configuración |
| **Infra** | Reloj, red, disco, buffers, API del entorno, validación técnica, logging | La decisión de cuándo actuar |
| **Dominio** | Reglas, máquinas de estado, compuertas, política | El envío del efecto final |
| **Efectos** | Construcción del comando y su emisión; límites del entorno aplicados al emitir | La detección de la señal |
| **Estado** | Config efectiva, flags de runtime, colas, recuperación de sesión | El cálculo de magnitudes y el dibujo |
| **Presentación** | Vista, etiquetas, paneles | La decisión de actuar |
| **Orquestador** | Secuencia, guards globales, delegación | Fórmulas y señales en detalle |

## Dependencias

```text
Transformación pura  →  nada externo (solo otras funciones puras)

Infra                →  Transformación pura

Dominio              →  Transformación pura, Infra, Estado (solo lectura de config efectiva)

Efectos              →  Transformación pura, Infra, Estado

Presentación         →  Estado, Infra (lectura de métricas para mostrar)

Orquestador          →  todos (único lugar que une el flujo completo)
```

## Test de clasificación

Una unidad va a **Transformación pura** si puedes describirla solo con fórmula o transformación, sin mencionar el nombre del producto, la regla ni un parámetro de configuración.

Si necesitas mencionar **cuándo** o **por qué** → **Dominio**.
Si necesitas **emitir un comando** o **cambiar el mundo** → **Efectos**.
Si necesitas **mostrar** → **Presentación**.
Si necesitas **leer el entorno** → **Infra**.
Si necesitas **recordar config o flags** → **Estado**.
Si solo **ordenas llamadas** → **Orquestador**.

### Desempate

| Caso | Aspecto | Razón |
|---|---|---|
| Combina política y una fórmula | Dominio | No es transformación pura |
| Calcula y emite | Efectos (la fórmula, en Transformación pura) | Orquestar un efecto sigue siendo Efectos |
| Muestra un valor ya calculado | Presentación | Mostrar no decide |
| Fórmula y compuerta que la usa | Transformación pura + Dominio | Separar cálculo y gate |

## Estructura de archivos

```text
<Proyecto>/
  <Puro>            ← Transformación pura
  <Infra>           ← Infra
  <Estado>          ← Estado
  <Dominio>         ← política; partir por flujo si crece
  <Efectos>         ← comandos que cambian el mundo
  <Presentacion>    ← solo refleja
  <Orquestador>     ← secuencia y cableado
```

Orden de extracción si hoy es un monolito: Puro → Infra y Efectos → Dominio → Presentación → Orquestador reducido a cableado.

## Checklist de revisión

- [ ] La unidad nueva tiene **un aspecto principal** escrito en el encabezado.
- [ ] Transformación pura no incluye APIs de entorno ni de efectos.
- [ ] Dominio delega el efecto a Efectos.
- [ ] Presentación solo lee estado ya calculado.
- [ ] No se duplicó una transformación que ya existe en Transformación pura.
- [ ] El comportamiento observable sigue igual con los mismos insumos de prueba.
