import type { Ticker } from 'pixi.js';
import type { ManagerLike } from '../types';
import type { Observable} from 'rxjs';
import { ReplaySubject } from 'rxjs';

export abstract class AbstractManager implements ManagerLike {
  protected _isActive: boolean = false;
  protected _requestObject$: ReplaySubject<string> = new ReplaySubject();

  abstract reset(): void;

  update(ticker: Ticker): boolean {
    if (!this._isActive) {
      return false;
    }
    return true;
  }

  abstract receiveObject(identifier: string, obj: any): void;

  get requestObject$(): Observable<string> {
    return this._requestObject$;
  }

  // Statics

  static getInstance(): ManagerLike {
    throw new Error('Method not implemented.');
  }
}
