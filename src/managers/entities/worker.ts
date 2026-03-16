import { CITY_SIZE, CITY_TIER } from '../../configs/city.config';
import { WORKER_SIZE } from '../../configs/worker.config';
import { BASE_DURATION } from '../../configs/world.config';
import type { SpatialClientLike, SpatialHash } from '../../utils/spatial-hash';
import type { City } from './city';
import type { WorkerEntityType, HashablePoolable } from './types';
import type { Workshop } from './workshop';

function closestPointOnCircle(circlePos: number[], radius: number, extPos: number[]): number[] {
  const [x1, y1] = circlePos;
  const [x0, y0] = extPos;

  const dx = x0 - x1;
  const dy = y0 - y1;
  const len = Math.hypot(dx, dy);

  // Fallback if the point is exactly at the center
  if (len === 0) {
    return [x1 + radius, y1];
  }

  return [x1 + (dx / len) * radius, y1 + (dy / len) * radius];
}

export class WorkshopWorker implements HashablePoolable {
  client: SpatialClientLike;

  public readonly tier: number;

  private _startPosition: number[];
  private _moveDelta: number[];
  private _duration: number;

  constructor(
    private _spatialHash: SpatialHash,
    public readonly type: WorkerEntityType,
    workshop: Workshop,
    city: City,
    private _timeOffset: number
  ) {
    this.type = type;
    this._startPosition = [workshop.client.position[0], workshop.client.position[1]];
    const endPosition = closestPointOnCircle(city.client.position, CITY_SIZE / 2, this._startPosition);
    this._moveDelta = [endPosition[0] - this._startPosition[0], endPosition[1] - this._startPosition[1]];

    this.client = this._spatialHash.createNewClient([0, 0], [WORKER_SIZE, WORKER_SIZE], this);

    this.tier = workshop.tier;
    this._duration = (this.tier - CITY_TIER) * BASE_DURATION;

    this.update(0);
  }

  update(totalMS: number): void {
    const t = Math.abs(((totalMS + this._timeOffset) % (2 * this._duration)) / this._duration - 1);
    const [x, y] = this._startPosition;
    const [xD, yD] = this._moveDelta;

    this.client.position[0] = x + t * xD;
    this.client.position[1] = y + t * yD;
    this._spatialHash.updateClient(this.client);
  }
}
