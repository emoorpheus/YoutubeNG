import { CustomEventTarget, TypedCustomEvent } from '../custom-event-target';

export interface StringConvertible {
  toString(): string;
}

export type FetchTarget = Request | StringConvertible;

let registry: FetchRegistry | null = null;

export interface FetchRequestInfo {
  url: URL;
  resource: FetchTarget;
  init?: RequestInit | undefined;
}

type EventMap = {
  request: CustomEvent<FetchRequestInfo>;
  response: CustomEvent<Response>;
};

export class FetchRegistry extends CustomEventTarget<EventMap> {
  #originalFetch: typeof fetch;
  #fetchCount = 0;

  private constructor() {
    super();

    this.#originalFetch = window.fetch.bind(window);
    window.fetch = this.#customFetch;
  }

  static async #dumpBody(resource: Request | Response) {
    try {
      const isFetchObject =
        (typeof Request !== 'undefined' && resource instanceof Request) ||
        (typeof Response !== 'undefined' && resource instanceof Response);
      if (!isFetchObject) return null;

      const blob = await resource.clone().blob();
      if (!blob.size) return null;

      const fr = new FileReader();

      const res = new Promise<string | ArrayBuffer | null>((resolve) => {
        fr.addEventListener('load', () => {
          resolve(fr.result);
        });
        fr.addEventListener('error', () => {
          resolve(null);
        });
        fr.addEventListener('abort', () => {
          resolve(null);
        });
      });

      fr.readAsDataURL(blob);

      return await res;
    } catch {
      return null;
    }
  }

  #customFetch = (
    resource: FetchTarget,
    init?: RequestInit
  ): Promise<Response> => {
    // Fast path: no listeners and not debugging — pass straight through with
    // zero allocations (no URL object, no CustomEvent dispatch). Tracking
    // block off is the common case for most sessions.
    if (
      !window.__ytng_debug__ &&
      !this.hasListeners('request') &&
      !this.hasListeners('response')
    ) {
      return this.#originalFetch(resource as Parameters<typeof fetch>[0], init);
    }

    return this.#interceptedFetch(resource, init);
  };

  #interceptedFetch = async (
    resource: FetchTarget,
    init?: RequestInit
  ): Promise<Response> => {
    const id = this.#fetchCount++;
    const isRequest =
      typeof Request !== 'undefined' && resource instanceof Request;

    if (window.__ytng_debug__) {
      console.debug(`Request ${id}:`, resource);
      init && console.debug(`Options  ${id}:`, init);

      if (isRequest) {
        const reqBody = await FetchRegistry.#dumpBody(resource);
        reqBody && console.debug(`Request Body ${id}:`, reqBody);
      }
    }

    let reqAllowed = true;
    if (this.hasListeners('request')) {
      let url: URL | null = null;
      try {
        url = new URL(
          isRequest ? resource.url : String(resource),
          document.location.href
        );
      } catch {
        url = null;
      }

      if (url !== null) {
        reqAllowed = this.dispatchEvent(
          new TypedCustomEvent('request', {
            detail: { url, resource, init },
            cancelable: true
          })
        );
      }
    }

    if (!reqAllowed) {
      if (window.__ytng_debug__) {
        console.info(
          `Fetch request ${id} was cancelled by listener.`,
          resource,
          init
        );
      }
      throw new TypeError('Failed to fetch');
    }

    const res = await this.#originalFetch(
      resource as Parameters<typeof fetch>[0],
      init
    );

    if (window.__ytng_debug__) {
      console.debug(`Response ${id}:`, res);

      const resBody = await FetchRegistry.#dumpBody(res);
      resBody && console.debug(`Response Body ${id}:`, resBody);
    }

    let resAllowed = true;
    if (this.hasListeners('response')) {
      resAllowed = this.dispatchEvent(
        new TypedCustomEvent('response', { detail: res, cancelable: true })
      );
    }

    if (!resAllowed) {
      if (window.__ytng_debug__) {
        console.info(
          `Fetch response ${id} was cancelled by listener.`,
          res
        );
      }
      throw new TypeError('Failed to fetch');
    }

    return res;
  };

  static getInstance() {
    if (!registry) {
      registry = new FetchRegistry();
    }
    return registry;
  }

  dispose() {
    if (window.fetch === this.#customFetch) {
      window.fetch = this.#originalFetch;
    }
    this.clearListeners();
    registry = null;
  }
}