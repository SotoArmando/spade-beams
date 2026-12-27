/** Escuela: Rutinas. */
import { Camera } from "@babylonjs/core/Cameras/camera";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import type { Engine } from "@babylonjs/core/Engines/engine";
import type { WorldBounds } from "../tipos/world";

export type SceneContext = {
  scene: Scene;
  camera: FreeCamera;
  bounds: WorldBounds;
};

/**
 * Escena 2.5D vertical: plano XY, cámara ortográfica mirando desde -Z.
 * El jugador se mueve abajo; los enemigos aparecen arriba y bajan.
 */
export function createGameScene(engine: Engine, worldHeight: number): SceneContext {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  scene.autoClear = true;
  scene.skipPointerMovePicking = true;
  scene.pointerMovePredicate = () => false;

  const camera = new FreeCamera("orthoCam", new Vector3(0, 0, -20), scene);
  camera.setTarget(Vector3.Zero());
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.minZ = 0.1;
  camera.maxZ = 40;
  camera.inputs.clear();

  const light = new HemisphericLight("fill", new Vector3(0, 0, -1), scene);
  light.intensity = 0.35;

  const bounds = applyOrthoBounds(camera, engine, worldHeight);

  return { scene, camera, bounds };
}

export function applyOrthoBounds(
  camera: FreeCamera,
  engine: Engine,
  worldHeight: number,
): WorldBounds {
  const aspect = engine.getRenderWidth() / Math.max(engine.getRenderHeight(), 1);
  const halfHeight = worldHeight / 2;
  const halfWidth = halfHeight * aspect;

  camera.orthoTop = halfHeight;
  camera.orthoBottom = -halfHeight;
  camera.orthoLeft = -halfWidth;
  camera.orthoRight = halfWidth;

  return { halfWidth, halfHeight };
}

const IDENTITY = Matrix.Identity();
const PICK_RAY = new Ray(Vector3.Zero(), new Vector3(0, 0, 1));

/** Convierte coordenadas de puntero a mundo (intersección con z = 0). */
export function pointerToWorld(
  scene: Scene,
  camera: FreeCamera,
  clientX: number,
  clientY: number,
  out: Vector3,
): Vector3 {
  scene.createPickingRayToRef(clientX, clientY, IDENTITY, PICK_RAY, camera);
  const distance =
    Math.abs(PICK_RAY.direction.z) < 1e-5 ? 0 : -PICK_RAY.origin.z / PICK_RAY.direction.z;
  return out.copyFrom(PICK_RAY.origin).addInPlace(PICK_RAY.direction.scaleInPlace(distance));
}
