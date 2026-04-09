import { Texture, Ticker } from 'pixi.js';

import { City } from './entities/city';
import { AbstractManager } from './abstract-manager';
import { WORLD_HALF_SIZE } from '../configs/world.config';
import { EntityType, entityTypes, ParticleClient } from './entities/types';

import { SpatialHash } from '../utils/spatial-hash';

export class WorldManager extends AbstractManager {
  private _spatialHash: SpatialHash<ParticleClient>;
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

    const textures = {} as Record<EntityType, Texture>;
    for (let i = 0, length = entityTypes.length; i < length; i++) {
      const type = entityTypes[i];
      textures[type] = Texture.from(type);
    }
    console.log(textures);

    this._cities.push(new City(textures, this._spatialHash, 0, 0));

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
