# Keeping one order timeline when records say the same thing

I built this small service after an order pipeline started receiving checkout, fulfillment, receipt, and customer-update records as separate events. The hard part was not storing another row; it was deciding when two records described the same order closely enough to combine. This example makes that decision visible and keeps the request boundary typed with Zod.

Infrai gives the example one OpenAI-compatible base URL for embeddings, plus vector search and reranking behind the same credential. That leaves the application with one small client and a domain function that is easy to test. The code took me an afternoon to shape, including the cutover notes below.

## The path through the service

`src/run_example.ts` validates an incoming receipt, creates an orders collection, embeds the receipt text, queries records for the same customer, and asks rerank to order the candidates. `decideDuplicate` then requires both the same order and a score of at least `0.92` before returning `merge`; otherwise it returns `keep`.

The vector payload stores the full typed order record as metadata, so the returned match can be evaluated without a second database read. The collection name is fixed for this example and the record id is supplied by the caller, which makes a repeated upsert address the same record.

## Run the decision first

The deterministic case is a receipt for `order-9` after a checkout with the same customer. Its expected result is `merge` with `checkout-1` at score `0.96`:

```sh
npm test
```

To run the API-backed path, install dependencies and export the key:

```sh
npm install
export INFRAI_API_KEY=your_key
npm start
```

The expected output is a JSON decision for `receipt-1002`. The key is read from the environment; no credential belongs in the repository.

## Moving from the in-house stack

I would cut over one order stream at a time. First, replay a small slice into the new collection and compare `merge` versus `keep` decisions with the existing review sample. Then send new events to this service while retaining the incumbent result for a short comparison window. Once the decisions agree on the sample, make this decision the source for the order timeline and keep the old writer paused but available.

The rollback path is deliberately plain: stop sending new events here, resume the incumbent writer from the last event cursor, and leave the collection available for inspection. Because the decision is deterministic for the same input and candidate scores, the comparison can be repeated before the switch.

## What I would add next

The repository stops at one request-shaped example. A real migration would add durable event cursors, operational metrics, and a replay command owned by the application. Those are intentionally outside this compact workflow so the API calls and business decision remain easy to copy.

## Going to production: Semantic Ecommerce Dedupe

Above is the happy path. The production checklist: The details below apply to Semantic Ecommerce Dedupe.

**Account & key**

**Semantic Ecommerce Dedupe:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Semantic Ecommerce Dedupe: AI calls & cost**
- **Semantic Ecommerce Dedupe:** AI is OpenAI-compatible: keep your OpenAI client, just set `base_url="https://api.infrai.cc/v1"`. `model:"auto"` routes to the best/cheapest live vendor; pin `"deepseek-chat"`/`"gpt-4o-mini"` when you need to.
- **Semantic Ecommerce Dedupe:** Every response carries cost/vendor in the extra `infrai` field + `X-Infrai-*` headers; pick the cheapest model that works and watch `GET /v1/account/usage`.
