import { CITY_SIZE, CITY_TIER } from '../configs/city.config';
import { WORKER_SIZE } from '../configs/worker.config';
import { WORKSHOP_SIZE, WORKSHOP_TIER_MAX } from '../configs/workshop.config';
import { BASE_DURATION, BASE_UNIT, WORLD_HALF_SIZE } from '../configs/world.config';
import type { EntityType, WorkerEntityType } from '../managers/entities/types';
import { workshopEntities, workerEntities } from '../managers/entities/types';

export const GPU_ATLAS_URL = 'assets/rts-assets.png';
export const GPU_STATIC_STRIDE = 7;
export const GPU_ROUTE_STRIDE = 12;
export const GPU_WORKER_STRIDE = 11;
export const GPU_GRID_DIMENSIONS: [number, number] = [100, 100];

interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PackedTierRange {
  offset: number;
  count: number;
}

export interface PackedWorldData {
  staticData: Float32Array;
  routeData: Float32Array;
  workerData: Float32Array;
  staticStride: number;
  routeStride: number;
  workerStride: number;
  staticCount: number;
  routeCount: number;
  workerCount: number;
  totalWorkerCount: number;
  totalEntityCount: number;
  staticTierRanges: PackedTierRange[];
  routeTierRanges: PackedTierRange[];
  workerTierRanges: PackedTierRange[];
  staticInstanceTiers: Uint16Array;
  routeInstanceTiers: Uint16Array;
  workerInstanceTiers: Uint16Array;
  routeWorkerCounts: Uint16Array;
  staticCells: Uint32Array[];
  routeCells: Uint32Array[];
  cellDimensions: [number, number];
  bounds: [[number, number], [number, number]];
}

const ATLAS_WIDTH = 105;
const ATLAS_HEIGHT = 151;
const WORLD_BOUNDS: [[number, number], [number, number]] = [
  [-WORLD_HALF_SIZE, -WORLD_HALF_SIZE],
  [WORLD_HALF_SIZE, WORLD_HALF_SIZE]
];

const ATLAS_FRAMES: Record<EntityType, AtlasFrame> = {
  city: { x: 2, y: 2, w: 101, h: 101 },
  farm: { x: 2, y: 107, w: 31, h: 31 },
  forest: { x: 37, y: 107, w: 31, h: 31 },
  mine: { x: 72, y: 107, w: 31, h: 31 },
  farmer: { x: 2, y: 142, w: 7, h: 7 },
  forester: { x: 13, y: 142, w: 7, h: 7 },
  miner: { x: 35, y: 142, w: 7, h: 7 }
};

function closestPointOnCircle(circlePos: number[], radius: number, extPos: number[]): number[] {
  const [x1, y1] = circlePos;
  const [x0, y0] = extPos;

  const dx = x0 - x1;
  const dy = y0 - y1;
  const len = Math.hypot(dx, dy);

  if (len === 0) {
    return [x1 + radius, y1];
  }

  return [x1 + (dx / len) * radius, y1 + (dy / len) * radius];
}

function saturate(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

function getCellIndex(x: number, y: number): [number, number] {
  const normalizedX = saturate((x - WORLD_BOUNDS[0][0]) / (WORLD_BOUNDS[1][0] - WORLD_BOUNDS[0][0]));
  const normalizedY = saturate((y - WORLD_BOUNDS[0][1]) / (WORLD_BOUNDS[1][1] - WORLD_BOUNDS[0][1]));

  return [
    Math.floor(normalizedX * (GPU_GRID_DIMENSIONS[0] - 1)),
    Math.floor(normalizedY * (GPU_GRID_DIMENSIONS[1] - 1))
  ];
}

function addIndexToCoveredCells(
  cells: number[][],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  instanceIndex: number
): void {
  const [minCellX, minCellY] = getCellIndex(minX, minY);
  const [maxCellX, maxCellY] = getCellIndex(maxX, maxY);

  for (let x = minCellX; x <= maxCellX; x++) {
    for (let y = minCellY; y <= maxCellY; y++) {
      cells[x * GPU_GRID_DIMENSIONS[1] + y].push(instanceIndex);
    }
  }
}

function addRouteToCells(
  cells: number[][],
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  routeIndex: number
): void {
  const dx = endX - startX;
  const dy = endY - startY;
  const routeLength = Math.hypot(dx, dy);
  const segmentCount = Math.max(1, Math.ceil(routeLength / BASE_UNIT));

  for (let segment = 0; segment < segmentCount; segment++) {
    const t0 = segment / segmentCount;
    const t1 = (segment + 1) / segmentCount;
    const x0 = startX + dx * t0;
    const y0 = startY + dy * t0;
    const x1 = startX + dx * t1;
    const y1 = startY + dy * t1;

    addIndexToCoveredCells(
      cells,
      Math.min(x0, x1) - WORKER_SIZE / 2,
      Math.min(y0, y1) - WORKER_SIZE / 2,
      Math.max(x0, x1) + WORKER_SIZE / 2,
      Math.max(y0, y1) + WORKER_SIZE / 2,
      routeIndex
    );
  }
}

function getAtlasUv(type: EntityType): [number, number, number, number] {
  const frame = ATLAS_FRAMES[type];
  return [
    frame.x / ATLAS_WIDTH,
    frame.y / ATLAS_HEIGHT,
    (frame.x + frame.w) / ATLAS_WIDTH,
    (frame.y + frame.h) / ATLAS_HEIGHT
  ];
}

function pushStaticEntity(buffer: number[], x: number, y: number, size: number, type: EntityType): void {
  const [u0, v0, u1, v1] = getAtlasUv(type);
  buffer.push(x, y, size, u0, v0, u1, v1);
}

function pushRoute(
  buffer: number[],
  startX: number,
  startY: number,
  deltaX: number,
  deltaY: number,
  duration: number,
  initialOffset: number,
  workerCount: number,
  type: WorkerEntityType
): void {
  const [u0, v0, u1, v1] = getAtlasUv(type);
  buffer.push(startX, startY, deltaX, deltaY, duration, initialOffset, WORKER_SIZE, workerCount, u0, v0, u1, v1);
}

function pushWorker(
  buffer: number[],
  startX: number,
  startY: number,
  deltaX: number,
  deltaY: number,
  duration: number,
  initialOffset: number,
  type: WorkerEntityType
): void {
  const [u0, v0, u1, v1] = getAtlasUv(type);
  buffer.push(startX, startY, deltaX, deltaY, duration, initialOffset, WORKER_SIZE, u0, v0, u1, v1);
}

export function createPackedWorldData(random: () => number = Math.random): PackedWorldData {
  const staticBuffer: number[] = [];
  const routeBuffer: number[] = [];
  const workerBuffer: number[] = [];
  const staticInstanceTiers: number[] = [];
  const routeInstanceTiers: number[] = [];
  const workerInstanceTiers: number[] = [];
  const routeWorkerCounts: number[] = [];
  const staticTierRanges = Array.from({ length: WORKSHOP_TIER_MAX + 1 }, () => ({ offset: 0, count: 0 }));
  const routeTierRanges = Array.from({ length: WORKSHOP_TIER_MAX + 1 }, () => ({ offset: 0, count: 0 }));
  const workerTierRanges = Array.from({ length: WORKSHOP_TIER_MAX + 1 }, () => ({ offset: 0, count: 0 }));
  const staticCells = Array.from({ length: GPU_GRID_DIMENSIONS[0] * GPU_GRID_DIMENSIONS[1] }, () => [] as number[]);
  const routeCells = Array.from({ length: GPU_GRID_DIMENSIONS[0] * GPU_GRID_DIMENSIONS[1] }, () => [] as number[]);
  const cityPosition = [0, 0];
  let totalWorkerCount = 0;

  for (let tier = WORKSHOP_TIER_MAX; tier >= 0; tier--) {
    const staticOffset = staticBuffer.length / GPU_STATIC_STRIDE;
    const routeOffset = routeBuffer.length / GPU_ROUTE_STRIDE;
    const workerOffset = workerBuffer.length / GPU_WORKER_STRIDE;

    if (tier > CITY_TIER) {
      const tierGap = tier - CITY_TIER;
      const duration = tierGap * BASE_DURATION;
      const startingOffset = random() * 2 * Math.PI;

      for (let workshopIndex = 0; workshopIndex < tier * 2; workshopIndex++) {
        const rotation = startingOffset + (workshopIndex * Math.PI) / tier;
        const workshopType = workshopEntities[Math.floor(random() * workshopEntities.length)];
        const workerType = workerEntities[workshopEntities.indexOf(workshopType)];
        const workshopX = cityPosition[0] + Math.cos(rotation) * tier * BASE_UNIT;
        const workshopY = cityPosition[1] + Math.sin(rotation) * tier * BASE_UNIT;
        const staticIndex = staticBuffer.length / GPU_STATIC_STRIDE;

        pushStaticEntity(staticBuffer, workshopX, workshopY, WORKSHOP_SIZE, workshopType);
        staticInstanceTiers.push(tier);
        addIndexToCoveredCells(
          staticCells,
          workshopX - WORKSHOP_SIZE / 2,
          workshopY - WORKSHOP_SIZE / 2,
          workshopX + WORKSHOP_SIZE / 2,
          workshopY + WORKSHOP_SIZE / 2,
          staticIndex
        );

        const workerCount = 2 * tierGap;
        const initialOffset = BASE_DURATION * random();
        const endPosition = closestPointOnCircle(cityPosition, CITY_SIZE / 2, [workshopX, workshopY]);
        const deltaX = endPosition[0] - workshopX;
        const deltaY = endPosition[1] - workshopY;
        const routeIndex = routeBuffer.length / GPU_ROUTE_STRIDE;

        pushRoute(routeBuffer, workshopX, workshopY, deltaX, deltaY, duration, initialOffset, workerCount, workerType);
        routeInstanceTiers.push(tier);
        routeWorkerCounts.push(workerCount);
        totalWorkerCount += workerCount;
        addRouteToCells(routeCells, workshopX, workshopY, endPosition[0], endPosition[1], routeIndex);

        for (let workerIndex = 0; workerIndex < workerCount; workerIndex++) {
          pushWorker(
            workerBuffer,
            workshopX,
            workshopY,
            deltaX,
            deltaY,
            duration,
            (2 * duration * workerIndex) / workerCount + initialOffset,
            workerType
          );
          workerInstanceTiers.push(tier);
        }
      }
    } else if (tier === CITY_TIER) {
      const staticIndex = staticBuffer.length / GPU_STATIC_STRIDE;

      pushStaticEntity(staticBuffer, cityPosition[0], cityPosition[1], CITY_SIZE, 'city');
      staticInstanceTiers.push(tier);
      addIndexToCoveredCells(
        staticCells,
        cityPosition[0] - CITY_SIZE / 2,
        cityPosition[1] - CITY_SIZE / 2,
        cityPosition[0] + CITY_SIZE / 2,
        cityPosition[1] + CITY_SIZE / 2,
        staticIndex
      );
    }

    staticTierRanges[tier].offset = staticOffset;
    staticTierRanges[tier].count = staticBuffer.length / GPU_STATIC_STRIDE - staticOffset;
    routeTierRanges[tier].offset = routeOffset;
    routeTierRanges[tier].count = routeBuffer.length / GPU_ROUTE_STRIDE - routeOffset;
    workerTierRanges[tier].offset = workerOffset;
    workerTierRanges[tier].count = workerBuffer.length / GPU_WORKER_STRIDE - workerOffset;
  }

  const staticData = new Float32Array(staticBuffer);
  const routeData = new Float32Array(routeBuffer);
  const workerData = new Float32Array(workerBuffer);
  const staticCount = staticData.length / GPU_STATIC_STRIDE;
  const routeCount = routeData.length / GPU_ROUTE_STRIDE;
  const workerCount = workerData.length / GPU_WORKER_STRIDE;

  return {
    staticData,
    routeData,
    workerData,
    staticStride: GPU_STATIC_STRIDE,
    routeStride: GPU_ROUTE_STRIDE,
    workerStride: GPU_WORKER_STRIDE,
    staticCount,
    routeCount,
    workerCount,
    totalWorkerCount,
    totalEntityCount: staticCount + totalWorkerCount,
    staticTierRanges,
    routeTierRanges,
    workerTierRanges,
    staticInstanceTiers: Uint16Array.from(staticInstanceTiers),
    routeInstanceTiers: Uint16Array.from(routeInstanceTiers),
    workerInstanceTiers: Uint16Array.from(workerInstanceTiers),
    routeWorkerCounts: Uint16Array.from(routeWorkerCounts),
    staticCells: staticCells.map(cell => Uint32Array.from(cell)),
    routeCells: routeCells.map(cell => Uint32Array.from(cell)),
    cellDimensions: GPU_GRID_DIMENSIONS,
    bounds: WORLD_BOUNDS
  };
}
