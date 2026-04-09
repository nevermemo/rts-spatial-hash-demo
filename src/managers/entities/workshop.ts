import { Texture } from 'pixi.js';
import { CITY_TIER } from '../../configs/city.config';
import { WORKSHOP_SIZE } from '../../configs/workshop.config';
import { BASE_DURATION, BASE_UNIT } from '../../configs/world.config';
import type { SpatialClientLike, SpatialHash } from '../../utils/spatial-hash';
import type { City } from './city';
import { EntityType, HashablePoolable, ParticleClient, WorkshopEntityType } from './types';
import { workerEntities, workshopEntities } from './types';
import { WorkshopWorker } from './worker';

export class Workshop implements HashablePoolable {
  client: SpatialClientLike;

  private _workers: WorkshopWorker[] = [];

  constructor(
    textureCache: Record<EntityType, Texture>,
    private _spatialHash: SpatialHash<ParticleClient>,
    city: City,
    public readonly type: WorkshopEntityType,
    public tier: number,
    offsetRotation: number
  ) {
    this.client = this._spatialHash.createNewClient(
      new ParticleClient(
        textureCache[type],
        city.client.x + Math.cos(offsetRotation) * tier * BASE_UNIT,
        city.client.y + Math.sin(offsetRotation) * tier * BASE_UNIT,
        [WORKSHOP_SIZE, WORKSHOP_SIZE],
        this
      )
    );
    const workerType = workerEntities[workshopEntities.indexOf(this.type)];

    const tierGap = tier - CITY_TIER;
    const workerCount = 2 * tierGap;
    const initialOffset = BASE_DURATION * Math.random();
    for (let i = 0; i < workerCount; i++) {
      this._workers.push(
        new WorkshopWorker(
          textureCache,
          this._spatialHash,
          workerType,
          this,
          city,
          2 * (i / workerCount) * tierGap * BASE_DURATION + initialOffset
        )
      );
    }
  }

  update(totalMS: number): void {
    for (let worker of this._workers) {
      worker.update(totalMS);
    }
  }
}
