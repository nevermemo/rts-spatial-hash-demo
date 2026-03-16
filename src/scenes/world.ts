import { Container, Particle, ParticleContainer, Rectangle, Texture } from 'pixi.js';

import type { EntityType, WorkerEntityType } from '../managers/entities/types';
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

class NodedParticle extends Particle {
  public next?: NodedParticle;
  constructor(texture: Texture) {
    super({ texture, anchorX: 0.5, anchorY: 0.5 });
  }
}

class CountingParticleContainer extends ParticleContainer {
  public count: number = 0;
}

export class World extends Container {
  private readonly _textures: Record<EntityType, Texture>;
  private _poolHead?: NodedParticle;
  private readonly _tiers: TierObject[] = [];

  constructor() {
    super();

    const textures = {} as Record<EntityType, Texture>;
    for (let i = 0, length = entityTypes.length; i < length; i++) {
      const type = entityTypes[i];
      textures[type] = Texture.from(type);
    }
    this._textures = textures;

    for (let tier = WORKSHOP_TIER_MAX; tier >= 0; tier--) {
      const tierObject = this.buildTier(tier);
      this._tiers[tier] = tierObject;
      this.addChild(tierObject.parentContainer);
    }
  }

  populateWorld(clients: TrackingArray<SpatialClientLike>): void {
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

  private manageClients(clients: TrackingArray<SpatialClientLike>): void {
    let client: SpatialClientLike;
    let tier: number;
    let type: EntityType;
    let container: CountingParticleContainer;
    let particle: NodedParticle;

    for (let i = 0; i < clients.tracked; i++) {
      client = clients[i];
      tier = client.owner.tier;
      type = client.owner.type;
      container = this._tiers[tier].containers[type];

      particle = container.particleChildren[container.count] as NodedParticle;
      if (!particle) {
        particle = this.getParticle(type);
        container.particleChildren.push(particle);
      } else {
        particle.texture = this._textures[type];
      }
      particle.x = client.position[0];
      particle.y = client.position[1];

      container.count++;
    }
  }

  private tidyUpContainers(): void {
    for (let tier = 0; tier < this._tiers.length; tier++) {
      const { buildingContainer, workerContainer } = this._tiers[tier];

      let particles = buildingContainer.particleChildren as NodedParticle[];
      let lenght = particles.length;
      for (let i = buildingContainer.count; i < lenght; i++) {
        this.restoreParticle(particles[i]);
      }
      particles.length = buildingContainer.count;
      buildingContainer.update();

      particles = workerContainer.particleChildren as NodedParticle[];
      lenght = particles.length;
      for (let i = workerContainer.count; i < lenght; i++) {
        this.restoreParticle(particles[i]);
      }
      particles.length = workerContainer.count;
      workerContainer.update();
    }
  }

  private getParticle(type: EntityType): NodedParticle {
    let particle = this._poolHead;

    if (particle) {
      this._poolHead = particle.next;
      particle.next = undefined;
      particle.texture = this._textures[type];
      return particle;
    }

    return new NodedParticle(this._textures[type]);
  }

  private restoreParticle(particle: NodedParticle) {
    particle.next = this._poolHead;
    this._poolHead = particle;
  }
}
