import { CITY_SIZE, CITY_TIER } from '../../configs/city.config';
import { WORKSHOP_TIER_MAX } from '../../configs/workshop.config';
import type { SpatialClientLike, SpatialHash } from '../../utils/spatial-hash';
import type { CentralEntityType, HashablePoolable} from './types';
import { workshopEntities } from './types';
import { Workshop } from './workshop';

export class City implements HashablePoolable {
  readonly type: CentralEntityType = 'city';
  readonly client: SpatialClientLike;
  public readonly tier: number = CITY_TIER;

  private _workshops: Workshop[] = [];
  private readonly _random: () => number;

  constructor(
    private _spatialHash: SpatialHash,
    position: number[],
    random: () => number
  ) {
    this._random = random;
    this.client = this._spatialHash.createNewClient(position, [CITY_SIZE, CITY_SIZE], this);

    for (let tier = CITY_TIER + 1; tier <= WORKSHOP_TIER_MAX; tier++) {
      const startingOffset = this._random() * 2 * Math.PI;
      for (let i = 0; i < tier * 2; i++) {
        this._workshops.push(this.createWorkshop(tier, startingOffset + (i * Math.PI) / tier));
      }
    }
  }

  update(totalMS: number): void {
    for (let workshop of this._workshops) {
      workshop.update(totalMS);
    }
  }

  createWorkshop(tier: number, offsetRotation: number): Workshop {
    const type = workshopEntities[Math.floor(this._random() * workshopEntities.length)];
    return new Workshop(this._spatialHash, this, type, tier, offsetRotation, this._random);
  }
}
