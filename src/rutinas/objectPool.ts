/** Escuela: Rutinas. */
export type Poolable = {
  isActive: boolean;
  deactivate(): void;
};

/**
 * Pool de tamaño fijo. Si está lleno, acquire no crea más objetos.
 */
export class ObjectPool<T extends Poolable> {
  readonly items: T[] = [];

  constructor(
    factory: () => T,
    capacity: number,
  ) {
    for (let i = 0; i < capacity; i += 1) {
      this.items.push(factory());
    }
  }

  get capacity(): number {
    return this.items.length;
  }

  acquire(): T | null {
    for (const item of this.items) {
      if (!item.isActive) {
        return item;
      }
    }
    return null;
  }

  forActive(callback: (item: T) => void): void {
    for (const item of this.items) {
      if (item.isActive) {
        callback(item);
      }
    }
  }

  releaseAll(): void {
    for (const item of this.items) {
      item.deactivate();
    }
  }
}
