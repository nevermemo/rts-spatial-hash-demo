import { Container, Particle, ParticleContainer, Rectangle, Texture } from 'pixi.js';

import type { EntityType, ParticleClient, WorkerEntityType } from '../managers/entities/types';
import { entityTypes, workerEntities } from '../managers/entities/types';
import type { TrackingArray, SpatialClientLike } from '../utils/spatial-hash';
import { WORKSHOP_TIER_MAX } from '../configs/workshop.config';
import { BASE_UNIT } from '../configs/world.config';

interface TierObject {
  parentContainer: Container;
  buildingContainer: CountingParticleContainer;
  workerContainer: CountingParticleContainer;
  containers: Record<EntityType, CountingParticleContainer>;
}

class CountingParticleContainer extends ParticleContainer {
  public count: number = 0;
}

export class World extends Container {
  private readonly _tiers: TierObject[] = [];

  constructor() {
    super();

    for (let tier = WORKSHOP_TIER_MAX; tier >= 0; tier--) {
      const tierObject = this.buildTier(tier);
      this._tiers[tier] = tierObject;
      this.addChild(tierObject.parentContainer);
    }
  }

  populateWorld(clients: TrackingArray<ParticleClient>): void {
    this.resetContainerCounters();
    this.manageClients(clients);
    this.tidyUpContainers();
  }

  private buildTier(tier: number): TierObject {
    const halfSize = (tier + 1) * BASE_UNIT;
    const bounds = new Rectangle(-halfSize, -halfSize, 2 * halfSize, 2 * halfSize);

    const buildingContainer = new CountingParticleContainer({ dynamicProperties: { position: false } });
    buildingContainer.boundsArea = bounds;
    const workerContainer = new CountingParticleContainer({ dynamicProperties: { position: false } });
    workerContainer.boundsArea = bounds;
    const parentContainer = new Container();

    parentContainer.addChild(buildingContainer, workerContainer);

    const containers = {} as Record<EntityType, CountingParticleContainer>;
    for (let i = 0, length = entityTypes.length; i < length; i++) {
      const type = entityTypes[i];
      if (workerEntities.indexOf(type as WorkerEntityType) >= 0) {
        containers[type] = workerContainer;
      } else {
        containers[type] = buildingContainer;
      }
    }

    return {
      parentContainer,
      buildingContainer,
      workerContainer,
      containers
    };
  }

  private resetContainerCounters(): void {
    for (let tier = 0; tier < this._tiers.length; tier++) {
      this._tiers[tier].buildingContainer.count = 0;
      this._tiers[tier].workerContainer.count = 0;
    }
  }

  private manageClients(clients: TrackingArray<ParticleClient>): void {
    let client: ParticleClient;
    let tier: number;
    let type: EntityType;
    let container: CountingParticleContainer;

    for (let i = 0; i < clients.tracked; i++) {
      client = clients[i];
      tier = client.owner.tier;
      type = client.owner.type;
      container = this._tiers[tier].containers[type];

      container.particleChildren[container.count] = client;

      container.count++;
    }
  }

  private tidyUpContainers(): void {
    for (let tier = 0; tier < this._tiers.length; tier++) {
      const { buildingContainer, workerContainer } = this._tiers[tier];

      let particles = buildingContainer.particleChildren;
      particles.length = buildingContainer.count;
      buildingContainer.update();

      particles = workerContainer.particleChildren;
      particles.length = workerContainer.count;
      workerContainer.update();
    }
  }
}
