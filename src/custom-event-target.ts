export type TypedEventPartial<T, U> = {
  readonly currentTarget: T | null;
  readonly type: U;
};

type BaseTypedEvent<T, E extends Event, U> = E &
  TypedEventPartial<T, U>;

export type TypedCustomEvent<
  D,
  T,
  U = string
> = BaseTypedEvent<T, CustomEvent<D>, U>;

export const TypedCustomEvent = CustomEvent as {
  new <const U extends string, const D = undefined>(
    type: U,
    eventInitDict?: CustomEventInit<D>
  ): TypedCustomEvent<D, EventTarget, U>;

  prototype: BaseTypedEvent<EventTarget, CustomEvent<unknown>, string>;
};

type EventMapValue<
  T extends Record<string, Event>,
  K extends keyof T & string
> = T[K] extends Event ? T[K] : never;

export interface EventListener<
  Self,
  T extends Record<string, Event>,
  EventName extends keyof T
> {
  (this: Self, evt: T[EventName] & TypedEventPartial<Self, EventName>): void;
}

export interface EventListenerObject<
  Self,
  T extends Record<string, Event>,
  EventName extends keyof T
> {
  handleEvent: EventListener<Self, T, EventName>;
}

export type EventListenerArg<
  Self,
  T extends Record<string, Event>,
  EventName extends keyof T
> =
  | EventListener<Self, T, EventName>
  | EventListenerObject<Self, T, EventName>
  | null;

type RawListener =
  | ((this: unknown, evt: Event) => void)
  | { handleEvent: (evt: Event) => void };

interface ListenerEntry {
  callback: RawListener;
  capture: boolean;
  once: boolean;
  signal?: AbortSignal;
  abortHandler?: () => void;
}

export class CustomEventTarget<T extends Record<string, Event>> {
  private _ytngListeners: Record<string, ListenerEntry[]> = Object.create(null);

  private detachSignal(entry: ListenerEntry): void {
    if (
      entry.signal &&
      entry.abortHandler &&
      typeof entry.signal.removeEventListener === 'function'
    ) {
      entry.signal.removeEventListener('abort', entry.abortHandler);
    }
    entry.signal = undefined;
    entry.abortHandler = undefined;
  }

  addEventListener<K extends keyof T & string>(
    type: K,
    callback: EventListenerArg<this, T, K>,
    options?: boolean | AddEventListenerOptions
  ): void {
    if (!callback) return;

    const capture =
      typeof options === 'boolean' ? options : !!(options && options.capture);
    const once = !!(options && typeof options === 'object' && options.once);
    const signal =
      options && typeof options === 'object' ? options.signal : undefined;

    if (signal && signal.aborted) return;

    const cb = callback as unknown as RawListener;
    let list = this._ytngListeners[type];
    if (!list) {
      list = [];
      this._ytngListeners[type] = list;
    } else {
      for (let i = 0; i < list.length; i++) {
        if (list[i].callback === cb && list[i].capture === capture) return;
      }
    }

    const entry: ListenerEntry = { callback: cb, capture, once };
    if (signal && typeof signal.addEventListener === 'function') {
      const abortHandler = () => {
        this.removeEventListener(type, callback, capture);
      };
      entry.signal = signal;
      entry.abortHandler = abortHandler;
      signal.addEventListener('abort', abortHandler);
    }

    list.push(entry);
  }

  removeEventListener<K extends keyof T & string>(
    type: K,
    callback: EventListenerArg<this, T, K>,
    options?: boolean | EventListenerOptions
  ): void {
    if (!callback) return;

    const list = this._ytngListeners[type];
    if (!list) return;

    const capture =
      typeof options === 'boolean' ? options : !!(options && options.capture);
    const cb = callback as unknown as RawListener;

    for (let i = 0; i < list.length; i++) {
      if (list[i].callback === cb && list[i].capture === capture) {
        const entry = list[i];
        list.splice(i, 1);
        this.detachSignal(entry);
        break;
      }
    }

    if (list.length === 0) {
      delete this._ytngListeners[type];
    }
  }

  dispatchEvent<K extends keyof T & string>(
    event: EventMapValue<T, K> & { readonly type: K }
  ): boolean {
    const list = this._ytngListeners[event.type];
    if (!list || list.length === 0) return !event.defaultPrevented;

    const snapshot = list.slice();
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].once) {
        const entry = list[i];
        list.splice(i, 1);
        this.detachSignal(entry);
      }
    }
    if (list.length === 0) {
      delete this._ytngListeners[event.type];
    }

    for (let i = 0; i < snapshot.length; i++) {
      const cb = snapshot[i].callback;
      try {
        if (typeof cb === 'function') {
          cb.call(this, event);
        } else {
          cb.handleEvent(event);
        }
      } catch (err) {
        console.warn('[EventTarget] listener error:', err);
      }
    }

    return !event.defaultPrevented;
  }

  protected hasListeners<K extends keyof T & string>(type: K): boolean {
    const list = this._ytngListeners[type];
    return !!(list && list.length > 0);
  }

  protected clearListeners(): void {
    for (const type in this._ytngListeners) {
      const list = this._ytngListeners[type];
      for (let i = 0; i < list.length; i++) {
        this.detachSignal(list[i]);
      }
    }
    this._ytngListeners = Object.create(null);
  }
}

export type EventMapOf<T> =
  T extends CustomEventTarget<infer U>
    ? { [K in keyof U]: U[K] & TypedEventPartial<T, K> }
    : never;