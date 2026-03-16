import type { Ticker } from 'pixi.js';
import { SpatialHash } from '../utils/spatial-hash';
import { City } from './entities/city';
import { AbstractManager } from './abstract-manager';
import { WORLD_HALF_SIZE } from '../configs/world.config';

export class WorldManager extends AbstractManager {
  private _spatialHash: SpatialHash;
  private _totalMS: number = 0;

  private _cities: City[] = [];

  constructor() {
    super();
    this._spatialHash = new SpatialHash(
      [
        [-WORLD_HALF_SIZE, -WORLD_HALF_SIZE],
        [WORLD_HALF_SIZE, WORLD_HALF_SIZE]
      ],
      [100, 100]
    );

    this._cities.push(new City(this._spatialHash, [0, 0]));

    console.log(`Entity count: ${this._spatialHash.clientCount}`);
  }

  reset(): void {
    //
  }

  update(ticker: Ticker): boolean {
    this._totalMS += ticker.deltaMS;

    // const now = performance.now();

    for (let city of this._cities) {
      city.update(this._totalMS);
    }

    // console.log(performance.now() - now);

    return true;
  }

  receiveObject(identifier: string, obj: any): void {
    //
  }

  // Statics

  static instance: WorldManager | undefined;
  static override getInstance(): WorldManager {
    if (!WorldManager.instance) {
      WorldManager.instance = new WorldManager();
    }
    return WorldManager.instance;
  }
}
