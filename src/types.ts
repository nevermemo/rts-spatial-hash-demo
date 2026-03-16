import type { Container, Ticker, DestroyOptions } from 'pixi.js';
import type { Observable } from 'rxjs';

export interface SceneConfig {
  name: string;
  lazyLoad?: boolean;
  destroyOnUnload?: boolean;
  instance?: SceneLike | undefined;
  class: new () => SceneLike;
}

export interface ManagerList {
  [key: string]: ManagerLikeConstructor;
}

export interface SceneLike extends Container {
  readonly title: string;
  readonly isPlaying: boolean;
  reset(): void;
  resize(width: number, height: number): void;
  update(ticker: Ticker): boolean;
  toggle(visible: boolean, autoStartOrReset?: boolean): void;
  play(): void;
  stop(): void;
  destroy(options?: DestroyOptions): void;
}

export interface ManagerLikeConstructor {
  getInstance(): ManagerLike;
  new (): ManagerLike;
}

export interface ManagerLike {
  reset(): void;
  update(ticker: Ticker): boolean;
  receiveObject(identifier: string, obj: any): void;
  requestObject$: Observable<string>;
}
