import type { HashablePoolable } from '../managers/entities/types';

export interface SpatialClientLike {
  readonly position: number[];
  readonly dimensions: number[];
  readonly cells: {
    readonly min: number[];
    readonly max: number[];
    readonly nodes: TrackingArray<TrackingArray<SpatialNode>>;
  };
  queryId: number;
  readonly owner: HashablePoolable;
}

interface SpatialNode {
  prev?: SpatialNode;
  next?: SpatialNode;
  client: SpatialClientLike;
}

export class TrackingArray<T> extends Array<T> {
  public tracked: number = 0;

  pushTracked(item: T): number {
    this[this.tracked] = item;
    this.tracked++;
    return this.tracked;
  }

  clear(): TrackingArray<T> {
    this.tracked = 0;
    return this;
  }
}

function saturate(x: number): number {
  return Math.min(Math.max(x, 0.0), 1.0);
}

const tempXYArray = [0, 0];
const minCellIndex = [0, 0];
const maxCellIndex = [0, 0];

const tempFindNear = new TrackingArray<SpatialClientLike>();

export class SpatialHash {
  public static instance: SpatialHash;

  private _cells: Array<Array<SpatialNode | undefined>>;
  private _dimensions: number[];
  private _bounds: number[][];
  private _queryIds: number;

  private _clientCount: number = 0;

  constructor(bounds: number[][], dimensions: number[]) {
    const [x, y] = dimensions;
    this._cells = [...Array(x)].map(_ => [...Array(y)].map(_ => undefined));
    this._dimensions = dimensions;
    this._bounds = bounds;
    this._queryIds = 0;

    SpatialHash.instance = this;
  }

  get clientCount(): number {
    return this._clientCount;
  }

  createNewClient(position: number[], dimensions: number[], owner: HashablePoolable): SpatialClientLike {
    const client: SpatialClientLike = {
      position,
      dimensions,
      cells: {
        min: [-1, -1],
        max: [-1, -1],
        nodes: new TrackingArray<TrackingArray<SpatialNode>>()
      },
      queryId: -1,
      owner
    };

    this.insert(client);
    this._clientCount++;

    return client;
  }

  updateClient(client: SpatialClientLike): void {
    const [x, y] = client.position;
    const [w, h] = client.dimensions;

    tempXYArray[0] = x - w / 2;
    tempXYArray[1] = y - h / 2;
    this.getCellIndex(tempXYArray, minCellIndex);
    tempXYArray[0] = x + w / 2;
    tempXYArray[1] = y + h / 2;
    this.getCellIndex(tempXYArray, maxCellIndex);

    if (
      client.cells.min &&
      client.cells.min[0] === minCellIndex[0] &&
      client.cells.min &&
      client.cells.min[1] === minCellIndex[1] &&
      client.cells.max &&
      client.cells.max[0] === maxCellIndex[0] &&
      client.cells.max &&
      client.cells.max[1] === maxCellIndex[1]
    ) {
      return;
    }

    // this.removeClient(client);
    // this.insert(client);

    const nodes = client.cells.nodes;
    let i1 = client.cells.min;
    let i2 = client.cells.max;
    for (let x = i1[0], xn = i2[0]; x <= xn; ++x) {
      for (let y = i1[1], yn = i2[1]; y <= yn; ++y) {
        const xi = x - i1[0];
        const yi = y - i1[1];

        if (xi >= nodes.tracked || yi >= nodes[xi].tracked) {
          continue;
        }

        const node = nodes[xi][yi];

        if (node.next) {
          node.next.prev = node.prev;
        }
        if (node.prev) {
          node.prev.next = node.next;
        }

        if (!node.prev) {
          this._cells[x][y] = node.next;
        }
      }
    }

    this.clearClientNodes(client);

    for (let x = minCellIndex[0], xn = maxCellIndex[0]; x <= xn; ++x) {
      const xi = x - minCellIndex[0];
      if (nodes[xi]) {
        nodes.pushTracked(nodes[xi]);
      } else {
        nodes.pushTracked(new TrackingArray<SpatialNode>());
      }

      for (let y = minCellIndex[1], yn = maxCellIndex[1]; y <= yn; ++y) {
        const yi = y - minCellIndex[1];

        let head: SpatialNode;
        if (nodes[xi][yi]) {
          head = nodes[xi][yi];
          head.next = undefined;
          head.prev = undefined;
          nodes[xi].pushTracked(nodes[xi][yi]);
        } else {
          head = {
            next: undefined,
            prev: undefined,
            client: client
          };
          nodes[xi].pushTracked(head);
        }

        head.next = this._cells[x][y];
        const cell = this._cells[x][y];
        if (cell !== undefined) {
          cell.prev = head;
        }

        this._cells[x][y] = head;
      }
    }

    client.cells.min[0] = minCellIndex[0];
    client.cells.min[1] = minCellIndex[1];
    client.cells.max[0] = maxCellIndex[0];
    client.cells.max[1] = maxCellIndex[1];
  }

  findNear(
    position: number[],
    dimensions: number[],
    output: TrackingArray<SpatialClientLike> = tempFindNear.clear()
  ): TrackingArray<SpatialClientLike> {
    const [x, y] = position;
    const [w, h] = dimensions;

    tempXYArray[0] = x - w / 2;
    tempXYArray[1] = y - h / 2;
    this.getCellIndex(tempXYArray, minCellIndex);
    tempXYArray[0] = x + w / 2;
    tempXYArray[1] = y + h / 2;
    this.getCellIndex(tempXYArray, maxCellIndex);

    const clients = output;
    const queryId = this._queryIds++;

    let v: SpatialClientLike;
    let head: SpatialNode | undefined;
    for (let x = minCellIndex[0], xn = maxCellIndex[0]; x <= xn; ++x) {
      for (let y = minCellIndex[1], yn = maxCellIndex[1]; y <= yn; ++y) {
        head = this._cells[x][y];

        while (head) {
          v = head.client;
          head = head.next;

          if (v.queryId !== queryId) {
            v.queryId = queryId;
            clients.pushTracked(v);
          }
        }
      }
    }
    return clients;
  }

  removeClient(client: SpatialClientLike): void {
    const i1 = client.cells.min;
    const i2 = client.cells.max;

    if (i1[0] === -1 || i1[1] === -1 || i2[0] === -1 || i2[1] === -1 || client.cells.nodes.tracked === 0) {
      return;
    }

    const nodes = client.cells.nodes;
    for (let x = i1[0], xn = i2[0]; x <= xn; ++x) {
      for (let y = i1[1], yn = i2[1]; y <= yn; ++y) {
        const xi = x - i1[0];
        const yi = y - i1[1];

        if (xi >= nodes.tracked || yi >= nodes[xi].tracked) {
          continue;
        }

        const node = nodes[xi][yi];

        if (node.next) {
          node.next.prev = node.prev;
        }
        if (node.prev) {
          node.prev.next = node.next;
        }

        if (!node.prev) {
          this._cells[x][y] = node.next;
        }
      }
    }

    client.cells.min[0] = -1;
    client.cells.min[1] = -1;

    client.cells.max[0] = -1;
    client.cells.max[1] = -1;

    this.clearClientNodes(client);
  }

  private getCellIndex(position: number[], output: number[]): void {
    const x = saturate((position[0] - this._bounds[0][0]) / (this._bounds[1][0] - this._bounds[0][0]));
    const y = saturate((position[1] - this._bounds[0][1]) / (this._bounds[1][1] - this._bounds[0][1]));

    output[0] = Math.floor(x * (this._dimensions[0] - 1));
    output[1] = Math.floor(y * (this._dimensions[1] - 1));
  }

  private insert(client: SpatialClientLike): void {
    const [x, y] = client.position;
    const [w, h] = client.dimensions;

    tempXYArray[0] = x - w / 2;
    tempXYArray[1] = y - h / 2;
    this.getCellIndex(tempXYArray, minCellIndex);
    tempXYArray[0] = x + w / 2;
    tempXYArray[1] = y + h / 2;
    this.getCellIndex(tempXYArray, maxCellIndex);

    this.clearClientNodes(client);
    const nodes = client.cells.nodes;

    for (let x = minCellIndex[0], xn = maxCellIndex[0]; x <= xn; ++x) {
      const xi = x - minCellIndex[0];
      if (nodes[xi]) {
        nodes.pushTracked(nodes[xi]);
      } else {
        nodes.pushTracked(new TrackingArray<SpatialNode>());
      }

      for (let y = minCellIndex[1], yn = maxCellIndex[1]; y <= yn; ++y) {
        const yi = y - minCellIndex[1];

        let head: SpatialNode;
        if (nodes[xi][yi]) {
          head = nodes[xi][yi];
          head.next = undefined;
          head.prev = undefined;
          nodes[xi].pushTracked(nodes[xi][yi]);
        } else {
          head = {
            next: undefined,
            prev: undefined,
            client: client
          };
          nodes[xi].pushTracked(head);
        }

        head.next = this._cells[x][y];
        const cell = this._cells[x][y];
        if (cell !== undefined) {
          cell.prev = head;
        }

        this._cells[x][y] = head;
      }
    }

    client.cells.min[0] = minCellIndex[0];
    client.cells.min[1] = minCellIndex[1];
    client.cells.max[0] = maxCellIndex[0];
    client.cells.max[1] = maxCellIndex[1];
  }

  private clearClientNodes(client: SpatialClientLike): void {
    const nodes = client.cells.nodes;
    const count = nodes.tracked;
    for (let i = 0; i < count; i++) {
      nodes[i].clear();
    }
    nodes.clear();
  }
}
