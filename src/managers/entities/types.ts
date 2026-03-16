import type { SpatialClientLike } from '../../utils/spatial-hash';

export interface HashablePoolable {
  type: EntityType;
  client: SpatialClientLike;
  tier: number;
}

export const centralEntities = ['city'] as const;
export type CentralEntityType = (typeof centralEntities)[number];

export const workshopEntities = ['mine', 'farm', 'forest'] as const;
export type WorkshopEntityType = (typeof workshopEntities)[number];

export const workerEntities = ['miner', 'farmer', 'forester'] as const;
export type WorkerEntityType = (typeof workerEntities)[number];

export type EntityType = CentralEntityType | WorkshopEntityType | WorkerEntityType;
export const entityTypes: EntityType[] = [...centralEntities, ...workshopEntities, ...workerEntities];
