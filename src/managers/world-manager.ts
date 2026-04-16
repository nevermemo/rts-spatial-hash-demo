import type { Ticker } from 'pixi.js';
import { SpatialHash } from '../utils/spatial-hash';
import { createSeededRandom } from '../utils/random';
import { City } from './entities/city';
import { AbstractManager } from './abstract-manager';
import { WORLD_HALF_SIZE } from '../configs/world.config';
import { createPackedWorldData } from '../gpu/world-data';
import type { PackedWorldData } from '../gpu/world-data';

type WorldBackendMode = 'uninitialized' | 'cpu' | 'gpu';

export class WorldManager extends AbstractManager {
  private static readonly WORLD_SEED = 1337;

  private _mode: WorldBackendMode = 'uninitialized';
  private _spatialHash?: SpatialHash;
  private _totalMS: number = 0;
  private _gpuWorldData?: PackedWorldData;

  private _cities: City[] = [];

  constructor() {
    super();
    this._isActive = true;
  }

  reset(): void {
    //
  }

  update(ticker: Ticker): boolean {
    this._totalMS += ticker.deltaMS;

    if (!this._spatialHash) {
      return true;
    }

    for (const city of this._cities) {
      city.update(this._totalMS);
    }

    return true;
  }

  receiveObject(_identifier: string, _obj: any): void {
    //
  }

  activateCpuMode(): SpatialHash {
    if (!this._spatialHash) {
      const random = createSeededRandom(WorldManager.WORLD_SEED);

      this._spatialHash = new SpatialHash(
        [
          [-WORLD_HALF_SIZE, -WORLD_HALF_SIZE],
          [WORLD_HALF_SIZE, WORLD_HALF_SIZE]
        ],
        [100, 100]
      );

      this._cities.push(new City(this._spatialHash, [0, 0], random));
      console.log(`CPU entity count: ${this._spatialHash.clientCount}`);
    }

    this._mode = 'cpu';
    return this._spatialHash;
  }

  activateGpuMode(): PackedWorldData {
    if (!this._gpuWorldData) {
      this._gpuWorldData = createPackedWorldData(createSeededRandom(WorldManager.WORLD_SEED));
      console.log(`GPU entity count: ${this._gpuWorldData.totalEntityCount}`);
    }

    this._mode = 'gpu';
    return this._gpuWorldData;
  }

  get totalMS(): number {
    return this._totalMS;
  }

  get mode(): WorldBackendMode {
    return this._mode;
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
