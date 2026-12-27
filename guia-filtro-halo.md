# Guía del filtro de halo

Cómo está armado el filtro de lectura y cómo llevarlo a otro objeto, por ejemplo el reloj de un videojuego.

El filtro no pinta un resplandor encima del dibujo. Separa la tinta de su borde, convierte ese borde en una franja gris y vuelve a poner la tinta encima. El resultado es un halo que sale de la forma, no un blur genérico.

El gráfico vive en `HaloFilter`, en `src/App.tsx`, líneas 518 a 624. Los números que lo llenan salen de `ReadingFilter`, líneas 647 a 656. Si la entrada es mayor que 0, se inserta `EntranceMask`, líneas 480 a 488.

Hay dos copias del mismo gráfico:

| id | `solo` | Para qué |
| --- | --- | --- |
| `lectura-halo` | no | La página en vivo. La tinta sigue visible y la franja queda detrás. |
| `lectura-halo-solo` | sí | El lienzo. Quita la tinta y deja solo la franja, para pintarla encima de la página ya capturada. |

En vivo se aplica con CSS, sin lienzo:

```css
.lectura-halo {
  overflow: visible;
  filter: url(#lectura-halo);
}
```

El lienzo, en `commitFringe` dentro de `src/bakePage.ts`, hace otra cosa: dibuja la captura y le pone `ctx.filter = "url(#lectura-halo-solo)"`. Usa el id `solo` porque la letra ya está en la página de debajo. Si pones `#lectura-halo-solo` directo sobre un texto, las letras desaparecen.

## Qué hace cada paso

El orden importa. Cada primitiva deja un resultado con nombre y la siguiente lo toma de ahí.

1. **Sacar el núcleo opaco.** `feComponentTransfer` sobre el alfa de `SourceGraphic`, con pendiente 3 e intercepto -1. Lo semitransparente cae a cero. Lo sólido se queda. Resultado: `core`.

2. **Abrir el núcleo.** `feGaussianBlur` con `stdDeviation = spread`. Resultado: `soft`. `spread` es `max(0.6, fuerza × 0.5)`. Con fuerza 4, el desenfoque es de 2. Con fuerza 8, es de 4. El mínimo es 0.6 para que la franja no desaparezca.

3. **Medir el salto de color.** Dos matrices sobre `soft`:
   - `redAsAlpha` guarda en el alfa la diferencia rojo menos azul (`1 0 -1` en la fila del alfa).
   - `coverage` guarda el alfa del blur.
   - `feComposite` con operador `in` se queda con el salto solo donde hay cobertura. Resultado: `jump`.

4. **Abrir una compuerta dura.** Sobre `jump`, el alfa se estira con pendiente 40 e intercepto -18. Casi todo se vuelve 0 o 1. Resultado: `gate`. Esta compuerta marca dónde hay franja y dónde no.

5. **Volver gris la mancha.** `soft` pasa a luminancia (`0.2126, 0.7152, 0.0722`) y luego por `grayMatrix`. Esa matriz no es un gris neutro puro: acerca el color a un gris medio.

   ```
   pull = 0.35
   mid = 0.45
   keep = 0.65
   toward = 0.1575
   ```

   Cada canal conserva el 65 % de sí mismo y suma `0.1575 × alfa`. El alfa no se toca.

6. **Invertir, si hace falta.** Si el fondo está invertido, R, G y B pasan por pendiente -1 e intercepto 1. El alfa no se invierte. El resultado se sigue llamando `gray`, para que el resto del gráfico no cambie.

7. **Quitar la tinta de la mancha.** `feComposite` de `gray` fuera de `gate` (`operator="out"`). Lo que queda es la franja, sin el cuerpo de la letra. Resultado: `residue`.

8. **Regular la fuerza de la franja.** Hay dos caminos.
   - Sin por-tamaño: el alfa de `residue` se multiplica por `oscuridad / 100`.
   - Con por-tamaño: se toma el alfa de la tinta original, se desenfoca 6 px, se multiplica por 8 y una tabla interpola entre `oscuridadPequena / 100` y `oscuridadGrande / 100`. Las formas chicas y las grandes no reciben la misma franja. Resultado de ambos caminos: `fade`.

9. **Bajar la franja donde hay color, si `haloColor` es menor que 100.** Se mide la crominancia de la tinta (la diferencia entre el color y su luminancia), se desenfoca con el mismo `spread`, y esa máscara recorta `fade`. Cuanto más bajo es `colorAmount`, más se apaga la franja junto a tinta de color. Si `colorAmount` es 1, este bloque no existe y la franja sigue llamándose `fade`. Si es menor, el resultado pasa a llamarse `fadeOut`. El gráfico elige el nombre con `const fringe = colorAmount < 0.999 ? "fadeOut" : "fade"`.

10. **Entrada, si es mayor que 0.** No es un `feMorphology`. Un desenfoque del alfa original, con `stdDeviation = entrada` en píxeles, y un umbral:

    ```
    slope = 24
    threshold = 0.839
    intercept = 0.5 - 24 × 0.839
    ```

    Eso come el borde del cuerpo en fracciones de píxel. El resultado es `coreMask`. Con entrada 0, este paso no se inserta.

11. **Juntar.** Tres finales, según el modo.
    - `solo` y sin entrada: la franja fuera de `SourceGraphic`.
    - `solo` y con entrada: la franja fuera de `coreMask`.
    - En vivo y con entrada: la tinta recortada por `coreMask`, y encima la franja (`over`).
    - En vivo y sin entrada: la tinta, y encima la franja (`over`).

## Los mandos

| Mando en la interfaz | Prop | Qué cambia |
| --- | --- | --- |
| Fuerza del halo | `fuerza` | El radio del blur. `spread = max(0.6, fuerza × 0.5)`. |
| Oscuridad | `oscuridad` | Qué tan presente está la franja, de 0 a 1. |
| Por tamaño | `porTamano` | La franja depende del grosor de la forma. |
| Oscuridad pequeña / grande | `oscuridadPequena`, `oscuridadGrande` | Los dos extremos de esa tabla. |
| Color del halo | `colorFuerza` | Cuánto se apaga la franja junto a tinta con color. 100 la deja entera. |
| Entrada | `entrada` | Cuántos píxeles se come el cuerpo antes de componer. Acepta decimales. |
| Color invertido | `inverted` | Invierte el gris de la franja, no el alfa. |

## Recrearlo en otro sitio

El filtro tiene que vivir en el mismo documento que el elemento. Un `<svg>` de tamaño cero basta. El `id` del `<filter>` es el que usa el CSS.

```html
<svg width="0" height="0" aria-hidden="true" style="position:absolute">
  <filter id="halo" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
    <!-- los pasos de HaloFilter, con solo = false -->
  </filter>
</svg>
```

```css
.reloj {
  filter: url(#halo);
}
```

Usa el gráfico con `solo` en falso. El id `solo` es para cuando la forma ya está dibujada debajo y solo quieres la franja.

### El recorte

En la revista la región es `x="-2%" y="-2%" width="104%" height="104%"`. En una página alta, el 2 % son muchos píxeles. En un reloj de 160 px, el 2 % son 3 px y el halo se corta.

Para un objeto chico, declara la región en píxeles de más:

```html
<filter id="halo-reloj" x="-24" y="-24" width="208" height="208"
        filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
```

Esos 24 px tienen que ser mayores que `spread`. Si subes la fuerza, agranda también este margen. `overflow: visible` en el elemento ayuda, pero no reemplaza la región del filtro: lo que cae fuera de `x/y/width/height` no se dibuja.

### Lienzo o filtro directo

| Situación | Qué usar |
| --- | --- |
| El objeto se mueve, cambia de número o de color cada frame | `filter: url(#halo)` sobre el grupo. El lienzo quedaría atrasado. |
| La página es estática y el filtro en vivo pesa al hacer scroll | El lienzo, con el id `solo`, pintado una vez. |
| Quieres la franja y también la forma | `solo = false`. |
| La forma ya está en otra capa y solo falta el borde | `solo = true`, y esa capa no debe llevar el mismo filtro. |

`filter` en CSS rasteriza el elemento entero y todo lo que tiene dentro. En un reloj, ponlo en el grupo de la esfera, no en el HUD completo: si no, el minimapa y el texto de misión salen con la misma franja. Un `position: fixed` dentro de un elemento con `filter` deja de anclarse a la ventana.

## Caso: el reloj de un videojuego

La esfera, los números y las manecillas son la tinta. El fondo del HUD no entra al filtro.

Decisiones que cambian el resultado:

- **Entrada en 0.** Las manecillas y los ticks son finos. La entrada se come el cuerpo antes de componer. Con unas décimas de píxel, el segundero desaparece y solo queda una mancha. Sube la entrada solo si los números son gruesos y quieres que el halo nazca más adentro.
- **Fuerza baja, entre 2 y 4.** En pantalla de juego el reloj es pequeño. La misma fuerza que en un titular de revista se ve como un borrón. `spread` de 1 a 2 suele bastar.
- **Por tamaño encendido** si conviven números grandes y ticks finos. `oscuridadPequena` más baja que `oscuridadGrande` deja quietos los ticks y marca las horas. Al revés, los ticks brillan y los números se apagan.
- **Color del halo según la esfera.** Si los números son blancos o negros, deja `colorFuerza` en 100. Si la esfera tiene números rojos y el halo se tiñe, bájalo para apagar la franja junto a ese color.
- **Invertido solo si la esfera es clara y el halo tiene que ser claro**, o al revés. Invierte el gris de la franja. No invierte el dibujo del reloj: el reloj sigue siendo la tinta de `SourceGraphic`.
- **Región en `userSpaceOnUse`**, con margen mayor que `spread`, porque el reloj es chico.
- **Sin lienzo.** Las manecillas se mueven. Un canvas habría que repintarlo en cada tick. El filtro CSS se recalcula con el elemento.

Orden práctico para probarlo:

1. Monta el filtro con fuerza 3, oscuridad 80, sin por-tamaño, sin entrada, sin invertir, color 100.
2. Míralo solo con los números. Si la franja se corta, agranda `x/y/width/height`.
3. Añade las manecillas. Si el segundero se pierde, no subas la entrada: baja la fuerza o enciende por-tamaño y baja la oscuridad de lo pequeño.
4. Recién entonces prueba invertir y el recorte por color.

El mismo gráfico sirve para un marcador, un icono de objeto o un título de menú. Lo que se ajusta no es la cadena de primitivas: es el margen de la región, `spread`, si las formas chicas y grandes comparten franja, y si el objeto está quieto (lienzo) o vivo (CSS).
