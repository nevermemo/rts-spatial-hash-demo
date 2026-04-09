import { Circle } from 'pixi.js';
import { SpatialHash } from '../utils/spatial-hash';
import { AbstractScene } from './abstract-scene';
import { World } from './world';
import { ParticleClient } from '../managers/entities/types';

const DEFAULT_VIEWPORT = 105;
const MAX_ZOOM = 1;
const MIN_ZOOM = 0.024;
const ZOOM_CHANGE_MULTIPLIER = 0.1;
const DUBUG_EXTRA_ZOOM = 3;
const EXTRA_FIND_MARGIN = 0;

export class Camera extends AbstractScene {
    public title = 'camera';

    private _spatialHash: SpatialHash<ParticleClient> = SpatialHash.instance;

    private _world: World = new World();

    private _debugZoom: number = 1;
    private _zoom: number = 1;
    private _pos: number[] = [0, 0];
    private _dim: number[] = [DEFAULT_VIEWPORT, DEFAULT_VIEWPORT];

    private _lastWidth: number = DEFAULT_VIEWPORT;
    private _lastHeight: number = DEFAULT_VIEWPORT;

    private _isDragging: boolean = false;
    private _lastDragPos: number[] = [0, 0];

    private _wheelCallback: (event: WheelEvent) => void;

    constructor() {
        super();
        this.addChild(this._world);
        this.hitArea = new Circle(0, 0, Infinity);
        this.eventMode = 'static';
        this.cursor = 'grab';

        this.on('pointerdown', event => {
            if (event.button === 1) {
                this._debugZoom === 1 ? this._debugZoom = DUBUG_EXTRA_ZOOM : this._debugZoom = 1;
                this.resize(this._lastWidth, this._lastHeight);
            }
            this._isDragging = true;
            this.cursor = 'grabbing';
            this._lastDragPos[0] = event.global.x;
            this._lastDragPos[1] = event.global.y;
        });

        this.on('pointerup', () => {
            this._isDragging = false;
            this.cursor = 'grab';
        });

        this.on('pointerupoutside', () => {
            this._isDragging = false;
            this.cursor = 'grab';
        });

        this.on('pointermove', event => {
            if (!this._isDragging) {
                return;
            }

            const deltaX = event.global.x - this._lastDragPos[0];
            const deltaY = event.global.y - this._lastDragPos[1];

            this._lastDragPos[0] = event.global.x;
            this._lastDragPos[1] = event.global.y;

            const { a, d } = this.worldTransform;
            this.setPosition(this._pos[0] - deltaX / (this._zoom * a), this._pos[1] - deltaY / (this._zoom * d));
        });

        this._wheelCallback = (event: WheelEvent) => {
            const direction = event.deltaY > 0 ? -1 : 1;
            this.setZoom(this._zoom + direction * ZOOM_CHANGE_MULTIPLIER);
        };

        window.addEventListener(
            'wheel',
            this._wheelCallback,
            { passive: true }
        );
    }

    reset(): void {
        //
    }

    update(): boolean {
        this.populateWorld();
        return true;
    }

    resize(width: number, height: number): void {
        this._lastWidth = width;
        this._lastHeight = height;

        this.position.set(width / 2, height / 2);
        this.scale.set(Math.min(
            width / (DEFAULT_VIEWPORT * this._debugZoom),
            height / (DEFAULT_VIEWPORT * this._debugZoom)
        ));

        this.recalculateDimensions();
    }

    setPosition(x: number, y: number): void {
        this._pos[0] = x;
        this._pos[1] = y;
        this._world.position.set(-this._pos[0] * this._zoom, -this._pos[1] * this._zoom);
    }

    setZoom(value: number): void {
        this._zoom = Math.max(Math.min(MAX_ZOOM, value), MIN_ZOOM);
        this._world.scale.set(this._zoom);
        this._world.position.set(-this._pos[0] * this._zoom, -this._pos[1] * this._zoom);

        this.recalculateDimensions();
    }

    protected override onDestroy(): void {
        window.removeEventListener('wheel', this._wheelCallback);
    }

    private populateWorld(): void {
        // const now = performance.now();
        const clients = this._spatialHash.findNear(this._pos, this._dim);
        // console.log(performance.now() - now);
        this._world.populateWorld(clients);
    }

    private recalculateDimensions(): void {
        let targetWidth = DEFAULT_VIEWPORT / this._zoom;
        let targetHeight = targetWidth;

        if (this._lastWidth > this._lastHeight) {
            targetWidth = (targetHeight * this._lastWidth) / this._lastHeight;
        } else {
            targetHeight = (targetWidth * this._lastHeight) / this._lastWidth;
        }

        this._dim[0] = targetWidth + EXTRA_FIND_MARGIN;
        this._dim[1] = targetHeight + EXTRA_FIND_MARGIN;
    }
}
