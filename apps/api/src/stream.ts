import type { FastifyReply } from "fastify";

export interface StreamEvent {
  type: "snapshot" | "update" | "heartbeat";
  environment: string;
  version: number;
}

interface Subscriber {
  reply: FastifyReply;
}

export class StreamHub {
  private readonly subscribers = new Map<string, Set<Subscriber>>();

  subscribe(environmentKey: string, reply: FastifyReply): () => void {
    const set = this.subscribers.get(environmentKey) ?? new Set<Subscriber>();
    const sub: Subscriber = { reply };
    set.add(sub);
    this.subscribers.set(environmentKey, set);
    return () => {
      set.delete(sub);
      if (set.size === 0) this.subscribers.delete(environmentKey);
    };
  }

  broadcast(environmentKey: string, event: StreamEvent): void {
    const set = this.subscribers.get(environmentKey);
    if (!set) return;
    const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const sub of set) {
      try {
        sub.reply.raw.write(payload);
      } catch {
        set.delete(sub);
      }
    }
  }

  subscriberCount(environmentKey: string): number {
    return this.subscribers.get(environmentKey)?.size ?? 0;
  }
}
