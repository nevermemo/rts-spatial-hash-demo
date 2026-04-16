import { CITY_TIER } from '../../configs/city.config';
import { WORKSHOP_SIZE } from '../../configs/workshop.config';
import { BASE_DURATION, BASE_UNIT } from '../../configs/world.config';
import type { SpatialClientLike, SpatialHash } from '../../utils/spatial-hash';
import type { City } from './city';
import type { HashablePoolable, WorkshopEntityType } from './types';
import { workerEntities, workshopEntities } from './types';
import { WorkshopWorker } from './worker';

export class Workshop implements HashablePoolable {
  client: SpatialClientLike;

  private _workers: WorkshopWorker[] = [];

  constructor(
    private _spatialHash: SpatialHash,
    city: City,
    public readonly type: WorkshopEntityType,
    public tier: number,
    offsetRotation: number,
    random: () => number
  ) {
    this.client = this._spatialHash.createNewClient(
      [
        city.client.position[0] + Math.cos(offsetRotation) * tier * BASE_UNIT,
        city.client.position[1] + Math.sin(offsetRotation) * tier * BASE_UNIT
      ],
      [WORKSHOP_SIZE, WORKSHOP_SIZE],
      this
    );
    const workerType = workerEntities[workshopEntities.indexOf(this.type)];

    const tierGap = tier - CITY_TIER;
    const workerCount = 2 * tierGap;
    const initialOffset = BASE_DURATION * random();
    for (let i = 0; i < workerCount; i++) {
      this._workers.push(
        new WorkshopWorker(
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
