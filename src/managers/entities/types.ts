import { Particle, Texture } from 'pixi.js';
import { SpatialNode, TrackingArray, type SpatialClientLike } from '../../utils/spatial-hash';

export interface HashablePoolable {
  type: EntityType;
  client: SpatialClientLike;
  tier: number;
}

export class ParticleClient extends Particle implements SpatialClientLike {
  public cells = {
    min: [-1, -1],
    max: [-1, -1],
    nodes: new TrackingArray<TrackingArray<SpatialNode>>()
  };
  public queryId = -1;
  
  constructor(
    texture: Texture,
    public x: number,
    public y: number,
    public dimensions: number[],
    public owner: HashablePoolable
  ) {
    super({ texture, anchorX: 0.5, anchorY: 0.5 });
  }
}

export const centralEntities = ['city'] as const;
export type CentralEntityType = (typeof centralEntities)[number];

export const workshopEntities = ['mine', 'farm', 'forest'] as const;
export type WorkshopEntityType = (typeof workshopEntities)[number];

export const workerEntities = ['miner', 'farmer', 'forester'] as const;
export type WorkerEntityType = (typeof workerEntities)[number];

export type EntityType = CentralEntityType | WorkshopEntityType | WorkerEntityType;
export const entityTypes: EntityType[] = [...centralEntities, ...workshopEntities, ...workerEntities];
