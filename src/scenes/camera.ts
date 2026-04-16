import { Circle } from 'pixi.js';
import { SpatialHash } from '../utils/spatial-hash';
import { AbstractScene } from './abstract-scene';
import { World } from './world';
import { GpuWorldRenderer, type GpuCullingStrategy } from '../gpu/gpu-world-renderer';
import { WorldManager } from '../managers/world-manager';

const DEFAULT_VIEWPORT = 105;
const MAX_ZOOM = 1;
const MIN_ZOOM = 0.024;
const ZOOM_CHANGE_MULTIPLIER = 0.1;
const DUBUG_EXTRA_ZOOM = 3;
const EXTRA_FIND_MARGIN = 0;

type CullingStrategy = 'gpu-route-grid' | 'gpu-no-culling' | 'gpu-entity-grid' | 'cpu-spatial-hash';

const CULLING_STRATEGIES: CullingStrategy[] = ['gpu-route-grid', 'gpu-no-culling', 'gpu-entity-grid', 'cpu-spatial-hash'];

export class Camera extends AbstractScene {
    public title = 'camera';

    private readonly _worldManager = WorldManager.getInstance();

    private _spatialHash?: SpatialHash;
    private _world?: World;
    private _gpuWorld?: GpuWorldRenderer;

    private _debugZoom: number = 1;
    private _zoom: number = 1;
    private _pos: number[] = [0, 0];
    private _dim: number[] = [DEFAULT_VIEWPORT, DEFAULT_VIEWPORT];
    private _cullingStrategyIndex: number = 0;

    private _lastWidth: number = DEFAULT_VIEWPORT;
    private _lastHeight: number = DEFAULT_VIEWPORT;

    private _isDragging: boolean = false;
    private _lastDragPos: number[] = [0, 0];

    private _wheelCallback: (event: WheelEvent) => void;
    private _keyDownCallback: (event: KeyboardEvent) => void;

    constructor() {
        super();

        this._spatialHash = this._worldManager.activateCpuMode();
        this._world = new World();
        this.addChild(this._world);

        try {
            this._gpuWorld = new GpuWorldRenderer(this._worldManager.activateGpuMode());
        } catch (error) {
            console.warn('GPU renderer unavailable. Using CPU SpatialHash culling only.', error);
            this._cullingStrategyIndex = CULLING_STRATEGIES.indexOf('cpu-spatial-hash');
        }

        this.applyCullingStrategy();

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

        this._keyDownCallback = (event: KeyboardEvent) => {
            if (event.key !== '.') {
                return;
            }

            this.cycleCullingStrategy();
        };

        window.addEventListener(
            'wheel',
            this._wheelCallback,
            { passive: true }
        );
        window.addEventListener('keydown', this._keyDownCallback);
    }

    reset(): void {
        //
    }

    update(): boolean {
        if (this.currentCullingStrategy === 'gpu-route-grid' && this._gpuWorld) {
            this._gpuWorld.render(this._worldManager.totalMS);
        } else {
            this.populateWorld();
        }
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
        this._gpuWorld?.resize(width, height);
        this._gpuWorld?.setView(this._pos, this._dim);
        this._gpuWorld?.setDisplayScale(1 / this._debugZoom);
    }

    setPosition(x: number, y: number): void {
        this._pos[0] = x;
        this._pos[1] = y;
        this._world?.position.set(-this._pos[0] * this._zoom, -this._pos[1] * this._zoom);
        this._gpuWorld?.setView(this._pos, this._dim);
    }

    setZoom(value: number): void {
        this._zoom = Math.max(Math.min(MAX_ZOOM, value), MIN_ZOOM);
        this._world?.scale.set(this._zoom);
        this._world?.position.set(-this._pos[0] * this._zoom, -this._pos[1] * this._zoom);

        this.recalculateDimensions();
        this._gpuWorld?.setView(this._pos, this._dim);
    }

    protected override onDestroy(): void {
        window.removeEventListener('wheel', this._wheelCallback);
        window.removeEventListener('keydown', this._keyDownCallback);
        this._gpuWorld?.destroy();
    }

    private get currentCullingStrategy(): CullingStrategy {
        return CULLING_STRATEGIES[this._cullingStrategyIndex];
    }

    private cycleCullingStrategy(): void {
        if (!this._gpuWorld) {
            return;
        }

        this._cullingStrategyIndex = (this._cullingStrategyIndex + 1) % CULLING_STRATEGIES.length;
        this.applyCullingStrategy();
    }

    private applyCullingStrategy(): void {
        const strategy = this.currentCullingStrategy;
        const isGpuStrategy = strategy === 'gpu-route-grid' && !!this._gpuWorld;

        if (this._world) {
            this._world.visible = !isGpuStrategy;
        }

        if (this._gpuWorld) {
            this._gpuWorld.canvas.style.display = isGpuStrategy ? 'block' : 'none';
            if (isGpuStrategy) {
                this._gpuWorld.setCullingStrategy(this.getGpuCullingStrategy(strategy));
            }
        }

        console.log(`Culling strategy: ${strategy}`);
    }

    private getGpuCullingStrategy(strategy: CullingStrategy): GpuCullingStrategy {
        switch (strategy) {
            case 'gpu-no-culling':
                return 'none';
            case 'gpu-entity-grid':
                return 'entity-grid';
            case 'gpu-route-grid':
            default:
                return 'route-grid';
        }
    }

    private populateWorld(): void {
        if (!this._spatialHash || !this._world) {
            return;
        }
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
