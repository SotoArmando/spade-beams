export type WorldBounds = {
  halfWidth: number;
  halfHeight: number;
};

export type Collider = {
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
};

export type GameState = "playing" | "gameover";
