import OpenAI from "openai";
import type { OrderRecord } from "./semantic_dedupe.ts";

type Envelope<T> = { ok: boolean; data?: T; error?: { code?: string; message?: string }; metadata?: unknown };
type VectorMatch = { metadata?: OrderRecord; score?: number };

export class InfraiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export class InfraiClient {
  private key: string;
  private baseUrl = "https://api.infrai.cc";
  private openai: OpenAI;

  constructor(key: string) {
    this.key = key;
    this.openai = new OpenAI({ apiKey: key, baseURL: "https://api.infrai.cc/v1" });
  }

  async embedding(text: string): Promise<number[]> {
    const response = await this.openai.embeddings.create({ model: "text-embedding-3-small", input: text });
    return response.data[0]?.embedding ?? [];
  }

  private async request<T>(path: string, body: Record<string, unknown>): Promise<T> {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const envelope = await response.json() as Envelope<T>;
      if (envelope.ok) return envelope.data as T;
      if (response.status === 429 && attempt < 3) {
        const retryAfter = Number(response.headers.get("retry-after") ?? "0");
        const delay = retryAfter > 0 ? retryAfter * 1000 : 250 * 2 ** attempt;
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw new InfraiError(envelope.error?.code ?? "REQUEST_REJECTED", envelope.error?.message ?? "Request rejected", response.status);
    }
    throw new InfraiError("REQUEST_REJECTED", "Request rejected", 429);
  }

  async createCollection(collection: string, dimension: number): Promise<unknown> {
    return this.request("/v1/vector/collection/create", { collection, dimension, metric: "cosine", metadata: { domain: "orders" } });
  }

  async upsert(collection: string, id: string, embedding: number[], record: OrderRecord): Promise<unknown> {
    return this.request("/v1/vector/upsert", { collection, vectors: [{ id, embedding, metadata: record }] });
  }

  async query(collection: string, embedding: number[], customerId: string): Promise<VectorMatch[]> {
    const data = await this.request<{ matches?: VectorMatch[] }>("/v1/vector/query", {
      collection, embedding, top_k: 5, filter: { customerId }, include_metadata: true
    });
    return data.matches ?? [];
  }

  async rerank(query: string, candidates: string[]): Promise<number[]> {
    const data = await this.request<{ results?: Array<{ relevance_score?: number }> }>("/v1/ai/rerank", {
      query, candidates, top_k: candidates.length, model: "auto", vendor: "cohere"
    });
    return (data.results ?? []).map((item) => item.relevance_score ?? 0);
  }
}
