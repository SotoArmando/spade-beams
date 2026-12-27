import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

const root = resolve("src");

const allow = {
  matematica: ["matematica", "tipos"],
  rutinas: ["rutinas", "matematica", "tipos"],
  estado: ["estado", "tipos"],
  dominio: ["dominio", "matematica", "rutinas", "estado", "tipos"],
  ejecucion: ["ejecucion", "matematica", "rutinas", "estado", "tipos"],
  ui: ["ui", "rutinas", "estado", "tipos"],
  simbolos: ["simbolos", "matematica", "rutinas", "tipos"],
  orquestador: ["orquestador", "matematica", "rutinas", "estado", "dominio", "ejecucion", "ui", "simbolos", "tipos"],
  tipos: ["tipos"],
};

const names = {
  matematica: "Matemática",
  rutinas: "Rutinas",
  estado: "Estado",
  dominio: "Dominio",
  ejecucion: "Ejecución",
  ui: "UI",
  simbolos: "Símbolos",
  orquestador: "Orquestador",
};

const noBabylon = new Set(["matematica", "estado", "dominio", "ejecucion", "tipos"]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = resolve(dir, name);
    if (statSync(abs).isDirectory()) {
      walk(abs, out);
    } else if (name.endsWith(".ts")) {
      out.push(abs);
    }
  }
  return out;
}

function schoolOf(file) {
  const rel = relative(root, file).replaceAll("\\", "/");
  if (rel === "vite-env.d.ts") {
    return "vite-env";
  }
  const top = rel.split("/")[0];
  return allow[top] ? top : null;
}

const errors = [];

for (const file of walk(root)) {
  const school = schoolOf(file);
  const rel = relative(root, file).replaceAll("\\", "/");
  if (!school) {
    errors.push(`${rel}: fuera de las escuelas y de tipos`);
    continue;
  }
  if (school === "vite-env") {
    continue;
  }

  const source = readFileSync(file, "utf8");
  if (school !== "tipos") {
    const expected = names[school];
    if (!source.startsWith(`/** Escuela: ${expected}`)) {
      errors.push(`${rel}: falta el encabezado /** Escuela: ${expected}`);
    }
  }

  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  for (const match of code.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) {
    const spec = match[1];
    if (spec.startsWith("@babylonjs") && noBabylon.has(school)) {
      errors.push(`${rel}: ${names[school]} no importa Babylon (${spec})`);
      continue;
    }
    if (!spec.startsWith(".")) {
      continue;
    }
    const resolved = resolve(dirname(file), spec);
    const tsPath = resolved.endsWith(".ts") ? resolved : `${resolved}.ts`;
    const target = schoolOf(tsPath);
    if (!target || target === "vite-env") {
      errors.push(`${rel}: importa fuera del mapa (${spec})`);
      continue;
    }
    if (!allow[school].includes(target)) {
      errors.push(`${rel}: ${names[school]} no puede importar ${names[target] ?? target} (${spec})`);
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log("escuelas ok");
