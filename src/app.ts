import type { Ticker, AssetsManifest} from 'pixi.js';
import { Application, Assets, Container } from 'pixi.js';
import Stats from 'stats.js';

import type { SceneLike, SceneConfig, ManagerList } from './types';

const bundleName = 'demos';

export class App {
  private readonly _pixiApp: Application;
  private readonly _stats: Stats = new Stats();

  private readonly _backgroundContainer = new Container({ label: 'background-container' });
  private readonly _gameContainer = new Container({ label: 'game-container' });
  private readonly _uiContainer = new Container({ label: 'ui-container' });

  private _sceneConfigs: SceneConfig[] = [];
  private _managers: ManagerList = {};

  private _lastWidth: number = window.innerWidth;
  private _lastHeight: number = window.innerHeight;

  constructor() {
    this._pixiApp = new Application();
  }

  private async loadAssetManifest(): Promise<AssetsManifest> {
    // Use a relative URL so the app works when hosted under a sub-path (e.g. GitHub Pages).
    const res = await fetch('assets/manifest.json', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Failed to fetch assets/manifest.json (${res.status})`);
    }
    const manifest = await res.json();
    return manifest;
  }

  private async loadAssetsFromManifest(): Promise<void> {
    const manifest = await this.loadAssetManifest();
    await Assets.init({
      // Relative basePath is compatible with GitHub Pages (/<repo>/assets/...).
      basePath: 'assets/',
      manifest
    });

    await Assets.loadBundle(bundleName);
  }

  async init(sceneConfigs: SceneConfig[] = [], managers: ManagerList = {}): Promise<void> {
    this._managers = managers;
    for (const managerName in this._managers) {
      this._managers[managerName].getInstance(); // Initialize managers
    }

    return this.loadAssetsFromManifest()
      .then(() =>
        this._pixiApp.init({
          resizeTo: window,
          backgroundAlpha: 0,
          antialias: true
        })
      )
      .then(async () => {
        const { canvas, stage, renderer, ticker } = this._pixiApp;
        ticker.maxFPS = 120;

        document.body.append(canvas);
        document.body.append(this._stats.dom);
        canvas.oncontextmenu = () => false;
        canvas.style.position = 'absolute';
        canvas.style.inset = '0';
        canvas.style.zIndex = '1';
        canvas.style.display = 'block';

        renderer.on('resize', (w, h) => this.resize(w, h));
        ticker.add(t => this.update(t));

        stage.addChild(this._backgroundContainer, this._gameContainer, this._uiContainer);

        this._sceneConfigs = [...sceneConfigs];
        for (let i = 0; i < this._sceneConfigs.length; i++) {
          const sceneConfig = this._sceneConfigs[i];

          if (!sceneConfig.lazyLoad) {
            this.getSceneInstance(i);
          }
        }
        this.loadScene(0);

        for (const managerName in this._managers) {
          const manager = this._managers[managerName].getInstance();
          manager.requestObject$.subscribe(identifier => {
            manager.receiveObject(identifier, this.getSceneInstance(identifier));
          });
        }

        this._pixiApp.resize();

        // document.addEventListener('click', () => this.requestFullScreen());
      })
      .catch(err => console.error(err));
  }

  destroy(): void {
    this._sceneConfigs.forEach(sceneConfig => {
      if (sceneConfig.instance) {
        sceneConfig.instance.destroy();
      }
    });

    Assets.unloadBundle(bundleName);
    this._pixiApp.destroy(true, true);
  }

  private resize(width: number, height: number): void {
    console.log(`Resized\nW: ${width}\nH: ${height}`);
    this._lastWidth = width;
    this._lastHeight = height;

    this._sceneConfigs.forEach(sceneConfig => sceneConfig.instance?.resize(width, height));
  }

  private update(ticker: Ticker): void {
    this._stats.update();

    for (const managerName in this._managers) {
      const managerClass = this._managers[managerName];
      managerClass.getInstance().update(ticker);
    }
    this._sceneConfigs.forEach(sceneConfig => sceneConfig.instance?.update(ticker));
  }

  private loadScene(identifier: number | string): void {
    const scene = this.getSceneInstance(identifier);
    if (!scene) {
      throw Error(`Scene [${identifier}] not found`);
    }
    this._gameContainer.addChild(scene);
    scene.toggle(true);
  }

  private unloadScene(identifier: number | string): void {
    const sceneConfig = this.getSceneConfig(identifier);
    if (!sceneConfig) {
      throw Error(`Scene [${identifier}] not found`);
    }
    if (!sceneConfig.instance) {
      return;
    }
    this._gameContainer.removeChild(sceneConfig.instance);

    if (sceneConfig.destroyOnUnload) {
      sceneConfig.instance.destroy();
      sceneConfig.instance = undefined;
    } else {
      sceneConfig.instance.toggle(true);
    }
  }

  private getSceneConfig(identifier: number | string): SceneConfig | undefined {
    let sceneConfig: SceneConfig | undefined;
    if (typeof identifier === 'number') {
      sceneConfig = this._sceneConfigs[identifier];
    } else {
      sceneConfig = this._sceneConfigs.find(sc => sc.name === identifier);
    }
    return sceneConfig;
  }

  private getSceneInstance(identifier: number | string): SceneLike | undefined {
    const sceneConfig = this.getSceneConfig(identifier);
    if (!sceneConfig) {
      return undefined;
    }

    if (!sceneConfig.instance) {
      sceneConfig.instance = new sceneConfig.class();
    }
    return sceneConfig.instance;
  }

  private sceneTransition(
    fromIdentifier: number | string | undefined,
    toIdentifier: number | string | undefined
  ): void {
    if (fromIdentifier !== undefined) {
      this.unloadScene(fromIdentifier);
    }
    if (toIdentifier !== undefined) {
      this.loadScene(toIdentifier);
    }
  }

  private requestFullScreen(): void {
    if (document.fullscreenEnabled && document.fullscreenElement === null) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen();
        //@ts-expect-error
      } else if (document.documentElement.mozRequestFullScreen) {
        //@ts-expect-error
        document.documentElement.mozRequestFullScreen();
        //@ts-expect-error
      } else if (document.documentElement.webkitRequestFullscreen) {
        //@ts-expect-error
        document.documentElement.webkitRequestFullscreen();
        //@ts-expect-error
      } else if (document.documentElement.msRequestFullscreen) {
        //@ts-expect-error
        document.documentElement.msRequestFullscreen();
      }
    }
  }
}
