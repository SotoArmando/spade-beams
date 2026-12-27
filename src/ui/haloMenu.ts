/** Escuela: UI. */
const SVG_NS = "http://www.w3.org/2000/svg";

const ENTRADA_SLOPE = 24;
const ENTRADA_THRESHOLD = 0.839;
const ENTRADA_INTERCEPT = 0.5 - ENTRADA_SLOPE * ENTRADA_THRESHOLD;

const PULL = 0.35;
const MID = 0.45;
const KEEP = 1 - PULL;
const TOWARD = PULL * MID;

type HaloSettings = {
  fuerza: number;
  oscuridad: number;
  porTamano: boolean;
  oscuridadPequena: number;
  oscuridadGrande: number;
  colorFuerza: number;
  entrada: number;
  inverted: boolean;
};

const DEFAULTS: HaloSettings = {
  fuerza: 3,
  oscuridad: 80,
  porTamano: false,
  oscuridadPequena: 100,
  oscuridadGrande: 30,
  colorFuerza: 100,
  entrada: 0,
  inverted: false,
};

export function mountHaloMenu(): void {
  const svg = document.querySelector<SVGSVGElement>("#halo-def");
  const menu = document.querySelector<HTMLElement>("#filter-menu");
  const fields = document.querySelector<HTMLElement>("#filter-fields");
  const toggle = document.querySelector<HTMLButtonElement>("#filter-menu-toggle");
  const active = document.querySelector<HTMLInputElement>("#halo-toggle");
  const reset = document.querySelector<HTMLButtonElement>("#halo-reset");
  if (!svg || !menu || !fields || !toggle || !active || !reset) {
    return;
  }

  const fuerza = mustRange("halo-fuerza");
  const oscuridad = mustRange("halo-oscuridad");
  const porTamano = mustCheck("halo-portamano");
  const oscuridadPequena = mustRange("halo-pequena");
  const oscuridadGrande = mustRange("halo-grande");
  const colorFuerza = mustRange("halo-color");
  const entrada = mustRange("halo-entrada");
  const inverted = mustCheck("halo-invertido");

  const paint = (): void => {
    const settings = readSettings({
      fuerza,
      oscuridad,
      porTamano,
      oscuridadPequena,
      oscuridadGrande,
      colorFuerza,
      entrada,
      inverted,
    });
    writeLabels(settings);
    oscuridad.disabled = settings.porTamano;
    oscuridadPequena.disabled = !settings.porTamano;
    oscuridadGrande.disabled = !settings.porTamano;
    document.body.classList.toggle("halo-on", active.checked);
    mountFilter(svg, settings);
  };

  fields.addEventListener("input", paint);
  active.addEventListener("change", paint);
  reset.addEventListener("click", () => {
    writeSettings(
      {
        fuerza,
        oscuridad,
        porTamano,
        oscuridadPequena,
        oscuridadGrande,
        colorFuerza,
        entrada,
        inverted,
      },
      DEFAULTS,
    );
    active.checked = true;
    paint();
  });
  toggle.addEventListener("click", () => {
    const collapsed = menu.classList.toggle("is-collapsed");
    toggle.setAttribute("aria-expanded", String(!collapsed));
  });
  window.addEventListener("resize", paint);

  paint();
}

function mustRange(id: string): HTMLInputElement {
  const node = document.querySelector<HTMLInputElement>(`#${id}`);
  if (!node) {
    throw new Error(`Falta #${id}`);
  }
  return node;
}

function mustCheck(id: string): HTMLInputElement {
  return mustRange(id);
}

function readSettings(inputs: {
  fuerza: HTMLInputElement;
  oscuridad: HTMLInputElement;
  porTamano: HTMLInputElement;
  oscuridadPequena: HTMLInputElement;
  oscuridadGrande: HTMLInputElement;
  colorFuerza: HTMLInputElement;
  entrada: HTMLInputElement;
  inverted: HTMLInputElement;
}): HaloSettings {
  return {
    fuerza: clamp(Number(inputs.fuerza.value), 1, 8),
    oscuridad: clamp(Number(inputs.oscuridad.value), 0, 100),
    porTamano: inputs.porTamano.checked,
    oscuridadPequena: clamp(Number(inputs.oscuridadPequena.value), 0, 100),
    oscuridadGrande: clamp(Number(inputs.oscuridadGrande.value), 0, 100),
    colorFuerza: clamp(Number(inputs.colorFuerza.value), 0, 100),
    entrada: clamp(Number(inputs.entrada.value), 0, 3),
    inverted: inputs.inverted.checked,
  };
}

function writeSettings(
  inputs: {
    fuerza: HTMLInputElement;
    oscuridad: HTMLInputElement;
    porTamano: HTMLInputElement;
    oscuridadPequena: HTMLInputElement;
    oscuridadGrande: HTMLInputElement;
    colorFuerza: HTMLInputElement;
    entrada: HTMLInputElement;
    inverted: HTMLInputElement;
  },
  settings: HaloSettings,
): void {
  inputs.fuerza.value = String(settings.fuerza);
  inputs.oscuridad.value = String(settings.oscuridad);
  inputs.porTamano.checked = settings.porTamano;
  inputs.oscuridadPequena.value = String(settings.oscuridadPequena);
  inputs.oscuridadGrande.value = String(settings.oscuridadGrande);
  inputs.colorFuerza.value = String(settings.colorFuerza);
  inputs.entrada.value = String(settings.entrada);
  inputs.inverted.checked = settings.inverted;
}

function writeLabels(settings: HaloSettings): void {
  const spread = Math.max(0.6, settings.fuerza * 0.5);
  setText("halo-fuerza-val", `${settings.fuerza} · spread ${spread.toFixed(2)}`);
  setText("halo-oscuridad-val", `${settings.oscuridad}%`);
  setText("halo-pequena-val", `${settings.oscuridadPequena}%`);
  setText("halo-grande-val", `${settings.oscuridadGrande}%`);
  setText("halo-color-val", `${settings.colorFuerza}%`);
  setText("halo-entrada-val", `${settings.entrada.toFixed(2)} px`);
}

function setText(id: string, text: string): void {
  const node = document.querySelector(`#${id}`);
  if (node) {
    node.textContent = text;
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

let filterGeneration = 0;

function mountFilter(svg: SVGSVGElement, settings: HaloSettings): void {
  const spread = Math.max(0.6, settings.fuerza * 0.5);
  const amount = settings.oscuridad / 100;
  const smallAmount = settings.oscuridadPequena / 100;
  const largeAmount = settings.oscuridadGrande / 100;
  const colorAmount = settings.colorFuerza / 100;
  const fringe = colorAmount < 0.999 ? "fadeOut" : "fade";
  const grayMatrix = `${KEEP} 0 0 ${TOWARD} 0  0 ${KEEP} 0 ${TOWARD} 0  0 0 ${KEEP} ${TOWARD} 0  0 0 0 1 0`;
  const id = `halo-${filterGeneration}`;
  filterGeneration += 1;

  const marginPx = Math.ceil(spread * 4 + settings.entrada * 4 + 8);
  const y = Math.max(100, Math.ceil((marginPx / 16) * 100));
  const x = Math.max(24, Math.ceil(y / 3));

  const filter = svgEl("filter", {
    id,
    x: `-${x}%`,
    y: `-${y}%`,
    width: `${100 + x * 2}%`,
    height: `${100 + y * 2}%`,
    "color-interpolation-filters": "sRGB",
  });

  const core = svgEl("feComponentTransfer", { in: "SourceGraphic", result: "core" }, filter);
  svgEl("feFuncA", { type: "linear", slope: 3, intercept: -1 }, core);
  svgEl("feGaussianBlur", { in: "core", stdDeviation: spread, result: "soft" }, filter);
  svgEl(
    "feColorMatrix",
    {
      in: "soft",
      result: "redAsAlpha",
      type: "matrix",
      values: "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 -1 0 0",
    },
    filter,
  );
  svgEl(
    "feColorMatrix",
    {
      in: "soft",
      result: "coverage",
      type: "matrix",
      values: "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
    },
    filter,
  );
  svgEl("feComposite", { in: "redAsAlpha", in2: "coverage", operator: "in", result: "jump" }, filter);
  const gate = svgEl("feComponentTransfer", { in: "jump", result: "gate" }, filter);
  svgEl("feFuncA", { type: "linear", slope: 40, intercept: -18 }, gate);
  svgEl(
    "feColorMatrix",
    {
      in: "soft",
      result: "luma",
      type: "matrix",
      values: "0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0",
    },
    filter,
  );
  svgEl(
    "feColorMatrix",
    {
      in: "luma",
      result: settings.inverted ? "grayStraight" : "gray",
      type: "matrix",
      values: grayMatrix,
    },
    filter,
  );
  if (settings.inverted) {
    const invert = svgEl("feComponentTransfer", { in: "grayStraight", result: "gray" }, filter);
    svgEl("feFuncR", { type: "linear", slope: -1, intercept: 1 }, invert);
    svgEl("feFuncG", { type: "linear", slope: -1, intercept: 1 }, invert);
    svgEl("feFuncB", { type: "linear", slope: -1, intercept: 1 }, invert);
  }
  svgEl("feComposite", { in: "gray", in2: "gate", operator: "out", result: "residue" }, filter);

  if (settings.porTamano) {
    svgEl(
      "feColorMatrix",
      {
        in: "SourceGraphic",
        result: "inkA",
        type: "matrix",
        values: "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
      },
      filter,
    );
    svgEl("feGaussianBlur", { in: "inkA", stdDeviation: 6, result: "mass" }, filter);
    const massScaled = svgEl("feComponentTransfer", { in: "mass", result: "massScaled" }, filter);
    svgEl("feFuncA", { type: "linear", slope: 8 }, massScaled);
    const sizeGain = svgEl("feComponentTransfer", { in: "massScaled", result: "sizeGain" }, filter);
    svgEl("feFuncA", { type: "table", tableValues: `${smallAmount} ${largeAmount}` }, sizeGain);
    svgEl("feComposite", { in: "residue", in2: "sizeGain", operator: "in", result: "fade" }, filter);
  } else {
    const fade = svgEl("feComponentTransfer", { in: "residue", result: "fade" }, filter);
    svgEl("feFuncA", { type: "linear", slope: amount }, fade);
  }

  if (colorAmount < 0.999) {
    svgEl(
      "feColorMatrix",
      {
        in: "SourceGraphic",
        result: "inkLuma",
        type: "matrix",
        values: "0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0",
      },
      filter,
    );
    svgEl(
      "feBlend",
      { in: "SourceGraphic", in2: "inkLuma", mode: "difference", result: "inkChromaRGB" },
      filter,
    );
    svgEl(
      "feColorMatrix",
      {
        in: "inkChromaRGB",
        result: "inkChroma",
        type: "matrix",
        values: "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 1 1 0 0",
      },
      filter,
    );
    svgEl("feGaussianBlur", { in: "inkChroma", stdDeviation: spread, result: "chromaSoft" }, filter);
    const chromaUnit = svgEl("feComponentTransfer", { in: "chromaSoft", result: "chromaUnit" }, filter);
    svgEl("feFuncA", { type: "linear", slope: 4 }, chromaUnit);
    const cut = svgEl("feComponentTransfer", { in: "chromaUnit", result: "cut" }, filter);
    svgEl("feFuncA", { type: "linear", slope: 1 - colorAmount }, cut);
    const colorGain = svgEl("feComponentTransfer", { in: "cut", result: "colorGain" }, filter);
    svgEl("feFuncA", { type: "linear", slope: -1, intercept: 1 }, colorGain);
    svgEl("feComposite", { in: "fade", in2: "colorGain", operator: "in", result: "fadeOut" }, filter);
  }

  if (settings.entrada > 0) {
    svgEl(
      "feGaussianBlur",
      { in: "SourceAlpha", stdDeviation: settings.entrada, result: "entradaBlur" },
      filter,
    );
    const coreMask = svgEl("feComponentTransfer", { in: "entradaBlur", result: "coreMask" }, filter);
    svgEl(
      "feFuncA",
      { type: "linear", slope: ENTRADA_SLOPE, intercept: ENTRADA_INTERCEPT },
      coreMask,
    );
    svgEl(
      "feComposite",
      { in: "SourceGraphic", in2: "coreMask", operator: "in", result: "letterCore" },
      filter,
    );
    svgEl("feComposite", { in: "letterCore", in2: fringe, operator: "over" }, filter);
  } else {
    svgEl("feComposite", { in: "SourceGraphic", in2: fringe, operator: "over" }, filter);
  }

  const scene = filter.cloneNode(true) as SVGFilterElement;
  const sceneId = `halo-scene-${filterGeneration}`;
  const margin = Math.ceil(spread * 4 + settings.entrada * 4 + 8);
  const canvas = document.querySelector<HTMLCanvasElement>("#renderCanvas");
  scene.id = sceneId;
  scene.setAttribute("filterUnits", "userSpaceOnUse");
  scene.setAttribute("x", String(-margin));
  scene.setAttribute("y", String(-margin));
  scene.setAttribute("width", String(Math.ceil((canvas?.clientWidth ?? window.innerWidth) + margin * 2)));
  scene.setAttribute("height", String(Math.ceil((canvas?.clientHeight ?? window.innerHeight) + margin * 2)));

  svg.replaceChildren(filter, scene);
  document.documentElement.style.setProperty("--halo-filter", `url(#${id})`);
  document.documentElement.style.setProperty("--halo-scene", `url(#${sceneId})`);
}

function svgEl(
  name: string,
  attrs: Record<string, string | number>,
  parent?: SVGElement,
): SVGElement {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, String(value));
  }
  parent?.appendChild(node);
  return node;
}
