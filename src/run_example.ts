import { InfraiClient } from "./infrai_client.ts";
import { decideDuplicate, orderRecordSchema } from "./semantic_dedupe.ts";

const key = process.env.INFRAI_API_KEY;
if (!key) throw new Error("Set INFRAI_API_KEY before running the example");

const incoming = orderRecordSchema.parse({
  recordId: "receipt-1002", orderId: "order-1002", event: "receipt", customerId: "customer-7",
  text: "Receipt for order 1002: two navy shirts, total 84.00", amount: 84
});
const prior = orderRecordSchema.parse({
  recordId: "checkout-1002", orderId: "order-1002", event: "checkout", customerId: "customer-7",
  text: "Checkout for order 1002: two navy shirts, total 84.00", amount: 84
});
const client = new InfraiClient(key);
const collection = "orders-semantic-dedupe";
const vector = await client.embedding(incoming.text);
await client.createCollection(collection, vector.length);
const priorVector = await client.embedding(prior.text);
await client.upsert(collection, prior.recordId, priorVector, prior);
const matches = await client.query(collection, vector, incoming.customerId);
const candidates = matches.flatMap((match) => match.metadata ? [match.metadata.text] : []);
const reranked = candidates.length > 0 ? await client.rerank(incoming.text, candidates) : [];
const decision = decideDuplicate(incoming, matches.flatMap((match, index) => match.metadata ? [{ record: match.metadata, score: reranked[index] ?? match.score ?? 0 }] : []));
console.log(JSON.stringify({ input: incoming.recordId, decision }, null, 2));
