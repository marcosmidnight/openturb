import type { ProgressProfile } from "./config";

export type EventType =
  | "ready" | "play" | "resume" | "pause" | "seek" | "buffer" | "heartbeat"
  | "ratechange" | "ended" | "exit" | "hidden" | "visible" | "click" | "error";

/** One playback event. `from`/`to`/`elapsed` describe media actually watched since the previous event. */
export type PlayerEvent = {
  seq: number;
  type: EventType;
  /** Media position, in seconds. */
  position: number;
  from?: number;
  to?: number;
  /** Wall-clock seconds of real playback covered by `from`→`to`. */
  elapsed: number;
  playback_rate: number;
  /** ISO timestamp (aligned to the server clock once a session exists). */
  at: string;
};

export type TrackingOptions = {
  /** Base URL of a collector, e.g. `https://stats.example.com/ot`. `POST {endpoint}/sessions` and `POST {endpoint}/events` are called. */
  endpoint: string;
  /** Free-form campaign label stored with the session. */
  campaign?: string;
  /** Free-form traffic source label stored with the session. */
  source?: string;
  /**
   * Keep a random visitor id in localStorage so returning visitors are
   * counted once (default `true`). Set `false` where you have no consent.
   */
  rememberVisitor?: boolean;
};

export type Session = {
  session: string;
  token: string;
  started_at: string;
  progress_profile?: ProgressProfile | null;
};

type Pending = Omit<PlayerEvent, "at"> & { occurred: number };

const BATCH = 60;
const DAY = 23 * 3600000;

/**
 * Delivers events to a collector: one session per page view, batched `fetch`
 * while the page lives, `sendBeacon` when it hides or unloads, and a
 * localStorage journal so batches that could not be delivered are replayed on
 * the visitor's next page view.
 */
export class Tracker {
  session?: Session;
  private starting?: Promise<void>;
  private retryAt = 0;
  private attempts = 0;
  private wall = Date.now();
  private monotonic = performance.now();
  private queue: Pending[] = [];
  private inFlight: Pending[] = [];
  private flushing = false;
  private readonly prefix: string;
  private readonly key: string;

  constructor(
    private readonly options: TrackingOptions,
    private readonly payload: () => Record<string, unknown>,
    private readonly storage: boolean,
    private readonly version: string,
    id: string,
  ) {
    this.prefix = `openturb-pending:${this.url("events")}:${id}:`;
    this.key = this.prefix + crypto.randomUUID();
    if (storage) void this.recover();
  }

  private url(path: string) {
    return this.options.endpoint.replace(/\/+$/, "") + "/" + path;
  }

  private async post(path: string, body: unknown) {
    const response = await fetch(this.url(path), {
      method: "POST",
      // text/plain keeps this a CORS "simple request": no preflight round trip.
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(body),
      credentials: "omit",
      keepalive: path === "events",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error(`OpenTurb collector answered ${response.status}`);
    return response.json();
  }

  /** Open the session, retrying with exponential backoff (max 60 s). */
  start(): Promise<void> {
    if (this.session || performance.now() < this.retryAt) return Promise.resolve();
    if (this.starting) return this.starting;
    const sentAt = performance.now();
    this.starting = this.post("sessions", this.payload())
      .then((result: Session) => {
        if (!result || typeof result.session !== "string" || typeof result.token !== "string") throw Error("Invalid session");
        this.session = result;
        // Align event timestamps with the server clock.
        const started = Date.parse(result.started_at);
        this.wall = Number.isFinite(started) ? started : Date.now();
        this.monotonic = sentAt;
      })
      .catch(() => {
        this.retryAt = performance.now() + Math.min(60000, 1000 * 2 ** Math.min(this.attempts++, 6));
      })
      .finally(() => {
        this.starting = undefined;
      });
    return this.starting;
  }

  push(event: Pending) {
    this.queue.push(event);
  }

  timestamp(occurred: number) {
    return new Date(this.wall + occurred - this.monotonic).toISOString();
  }

  private encode(batch: Pending[], mode: "fetch" | "beacon" | "recovery") {
    return {
      session: this.session!.session,
      token: this.session!.token,
      attempt_id: crypto.randomUUID(),
      delivery_mode: mode,
      player_version: this.version,
      events: batch.map(({ occurred, ...event }) => ({ ...event, at: this.timestamp(occurred) })),
    };
  }

  private persist(pending: Pending[]) {
    if (!this.storage) return;
    try {
      if (pending.length) {
        const body = this.encode(pending, "recovery");
        localStorage.setItem(this.key, JSON.stringify({ session: body.session, token: body.token, events: body.events, saved: Date.now() }));
      } else localStorage.removeItem(this.key);
    } catch {
      /* Storage denial or quota leaves the in-memory queue working. */
    }
  }

  /** Replay batches a previous page view could not deliver. */
  private async recover() {
    try {
      const keys = Object.keys(localStorage).filter((key) => key.startsWith(this.prefix) && key !== this.key);
      for (const key of keys) {
        const saved = JSON.parse(localStorage.getItem(key) || "null");
        if (!saved || !Array.isArray(saved.events) || Date.now() - saved.saved > DAY) {
          localStorage.removeItem(key);
          continue;
        }
        for (let i = 0; i < saved.events.length; i += BATCH)
          await this.post("events", {
            session: saved.session, token: saved.token, attempt_id: crypto.randomUUID(),
            delivery_mode: "recovery", player_version: this.version, events: saved.events.slice(i, i + BATCH),
          });
        localStorage.removeItem(key);
      }
    } catch {
      /* Keep saved batches for a later visit. */
    }
  }

  async flush(beacon = false) {
    if (!this.session) {
      if (!beacon) await this.start();
      if (!this.session) return;
    }
    if (!this.queue.length) return;
    this.persist([...this.inFlight, ...this.queue]);
    if (beacon) {
      for (let i = 0; i < this.queue.length; i += BATCH) {
        const body = JSON.stringify(this.encode(this.queue.slice(i, i + BATCH), "beacon"));
        if (!navigator.sendBeacon?.(this.url("events"), new Blob([body], { type: "text/plain;charset=UTF-8" }))) {
          void this.flush();
          return;
        }
      }
      // A beacon is never acknowledged: the events stay queued (and journaled)
      // and are confirmed by the next fetch. The collector deduplicates by
      // sequence number, so a double delivery is harmless.
      return;
    }
    if (this.flushing) return;
    this.flushing = true;
    try {
      while (this.queue.length) {
        const batch = this.queue.splice(0, BATCH);
        this.inFlight = batch;
        try {
          await this.post("events", this.encode(batch, "fetch"));
          this.inFlight = [];
          this.persist(this.queue);
        } catch {
          this.queue.unshift(...batch);
          this.inFlight = [];
          break;
        }
      }
    } finally {
      this.flushing = false;
    }
  }
}
