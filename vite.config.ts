import { defineConfig } from "vite";

export default defineConfig({
  appType: "spa",
  server: {
    host: true,
    port: 5173,
  },
  optimizeDeps: {
    include: [
      "@babylonjs/core/Engines/engine",
      "@babylonjs/core/scene",
      "@babylonjs/core/Materials/shaderMaterial",
      "@babylonjs/core/Meshes/meshBuilder",
      "@babylonjs/core/Meshes/thinInstanceMesh",
      "@babylonjs/core/Culling/ray",
    ],
  },
  build: {
    target: "es2022",
    sourcemap: true,
  },
});
