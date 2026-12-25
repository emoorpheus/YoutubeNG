// Adapted third-party code (resolveCommand), see NOTICE.

declare global {
  interface Window {
    _yttv?: Record<string, unknown>;
    // Debug toggle read by hooks/fetch.ts (set via devtools); optional.
    __ytng_debug__?: boolean;
  }
}

export type ResolveCommandPayload = Record<string, unknown>;

interface ResolveCommand {
  (command: ResolveCommandPayload, extra?: unknown): unknown;
}

export interface ResolveCommandHook {
  (
    originalFn: ResolveCommand,
    payload: ResolveCommandPayload,
    extra: unknown
  ): unknown;
}

const hasOwn = Object.prototype.hasOwnProperty;

let registry: ResolveCommandRegistry | null = null;
let pendingInstance: Promise<ResolveCommandRegistry> | null = null;

export class ResolveCommandRegistry {
  private static pollTimer: ReturnType<typeof setTimeout> | null = null;
  #originalFn: ResolveCommand;
  #cmds = new Map<string, ResolveCommandHook>();
  private hookTarget: { instance: { resolveCommand: ResolveCommand } };

  private resolveCommand = (
    command: Record<string, unknown>,
    extra?: unknown
  ) => {
    if (window.__ytng_debug__) {
      console.group('[ResolveCommandRegistry] Resolving');
      console.debug(`Command:`);
      console.debug(command);
      console.debug(`Extra:`);
      console.debug(extra);
      console.groupEnd();
    }

    if (this.#cmds.size === 0) {
      return this.#originalFn(command, extra);
    }

    if (command && typeof command === 'object') {
      for (const key in command) {
        if (!hasOwn.call(command, key)) continue;
        const hook = this.#cmds.get(key);
        if (hook) {
          try {
            return hook(this.#originalFn, command, extra);
          } catch (e) {
            console.warn(
              '[ResolveCommandRegistry] hook error for ' + key + ':',
              e
            );
            return this.#originalFn(command, extra);
          }
        }
      }
    }

    return this.#originalFn(command, extra);
  };

  private constructor(hookTargetName: string) {
    if (!ResolveCommandRegistry.checkHookTarget(hookTargetName)) {
      throw new Error(
        `Hook target "${hookTargetName}" not found in window._yttv`
      );
    }

    const hookTarget = window._yttv![hookTargetName] as {
      instance: { resolveCommand: ResolveCommand };
    };

    this.hookTarget = hookTarget;
    this.#originalFn = hookTarget.instance.resolveCommand.bind(
      hookTarget.instance
    );

    hookTarget.instance.resolveCommand = this.resolveCommand;

    if (window.__ytng_debug__) {
      console.debug('[ResolveCommandRegistry] Hooked:', this.#originalFn);
    }
  }

  private static checkHookTarget(targetName: string) {
    const target = window._yttv?.[targetName];

    return !!(
      target &&
      typeof target === 'function' &&
      'instance' in target &&
      target.instance !== null &&
      typeof target.instance === 'object' &&
      typeof (target.instance as Record<string, unknown>).resolveCommand ===
        'function'
    );
  }

  private static findHookTarget() {
    if (
      typeof window === 'undefined' ||
      !window._yttv ||
      typeof window._yttv !== 'object'
    ) {
      return null;
    }

    for (const key in window._yttv) {
      if (!hasOwn.call(window._yttv, key)) continue;
      if (this.checkHookTarget(key)) {
        return key;
      }
    }

    return null;
  }

  private static readonly POLL_TIMEOUT_MS = 30_000;
  private static readonly POLL_MAX_DELAY_MS = 1_000;

  private static async getHookTarget(): Promise<string> {
    const immediate = this.findHookTarget();
    if (immediate) return immediate;

    return new Promise((resolve, reject) => {
      const deadline = Date.now() + this.POLL_TIMEOUT_MS;
      let delay = 16;

      const poll = () => {
        this.pollTimer = null;
        const hook = this.findHookTarget();
        if (hook) return resolve(hook);

        if (Date.now() >= deadline) {
          return reject(
            new Error(
              `No resolveCommand hook target in window._yttv after ${this.POLL_TIMEOUT_MS}ms`
            )
          );
        }

        delay = Math.min(delay * 2, this.POLL_MAX_DELAY_MS);
        this.pollTimer = setTimeout(poll, delay);
      };

      this.pollTimer = setTimeout(poll, delay);
    });
  }

  static getInstance(): Promise<ResolveCommandRegistry> {
    if (registry) return Promise.resolve(registry);
    if (pendingInstance) return pendingInstance;

    pendingInstance = this.getHookTarget()
      .then((key) => {
        if (!registry) {
          registry = new ResolveCommandRegistry(key);
        }
        pendingInstance = null;
        return registry;
      })
      .catch((err) => {
        pendingInstance = null;
        throw err;
      });

    return pendingInstance;
  }

  setHook(command: string, fn: ResolveCommandHook) {
    this.#cmds.set(command, fn);
  }

  removeHook(command: string) {
    this.#cmds.delete(command);
  }

  dispatchCommand(payload: ResolveCommandPayload, extra?: unknown) {
    return this.#originalFn(payload, extra);
  }

  dispose() {
    if (ResolveCommandRegistry.pollTimer !== null) {
      clearTimeout(ResolveCommandRegistry.pollTimer);
      ResolveCommandRegistry.pollTimer = null;
    }
    if (this.hookTarget.instance.resolveCommand === this.resolveCommand) {
      this.hookTarget.instance.resolveCommand = this.#originalFn;
    }
    this.#cmds.clear();
    registry = null;
    pendingInstance = null;
  }
}

ResolveCommandRegistry.getInstance().catch((e) => {
  console.warn('[app_api] resolveCommand hook unavailable:', e);
});