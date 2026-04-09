import { Texture } from 'pixi.js';

import { CentralEntityType, EntityType, HashablePoolable, ParticleClient } from './types';
import { workshopEntities } from './types';
import { Workshop } from './workshop';

import { CITY_SIZE, CITY_TIER } from '../../configs/city.config';
import { WORKSHOP_TIER_MAX } from '../../configs/workshop.config';
import type { SpatialClientLike, SpatialHash } from '../../utils/spatial-hash';

export class City implements HashablePoolable {
  readonly type: CentralEntityType = 'city';
  readonly client: SpatialClientLike;
  public readonly tier: number = CITY_TIER;

  private _workshops: Workshop[] = [];

  constructor(
    textureCache: Record<EntityType, Texture>,
    private _spatialHash: SpatialHash<ParticleClient>,
    x: number,
    y: number
  ) {
    this.client = this._spatialHash.createNewClient(
      new ParticleClient(textureCache.city, x, y, [CITY_SIZE, CITY_SIZE], this)
    );

    for (let tier = CITY_TIER + 1; tier <= WORKSHOP_TIER_MAX; tier++) {
      const startingOffset = Math.random() * 2 * Math.PI;
      for (let i = 0; i < tier * 2; i++) {
        this._workshops.push(this.createWorkshop(textureCache, tier, startingOffset + (i * Math.PI) / tier));
      }
    }
  }

  update(totalMS: number): void {
    for (let workshop of this._workshops) {
      workshop.update(totalMS);
    }
  }

  createWorkshop(textureCache: Record<EntityType, Texture>, tier: number, offsetRotation: number): Workshop {
    const type = workshopEntities[Math.floor(Math.random() * workshopEntities.length)];
    return new Workshop(textureCache, this._spatialHash, this, type, tier, offsetRotation);
  }
}
