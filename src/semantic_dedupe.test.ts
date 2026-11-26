import assert from "node:assert/strict";
import { decideDuplicate, type OrderRecord } from "./semantic_dedupe.ts";

const prior: OrderRecord = { recordId: "checkout-1", orderId: "order-9", event: "checkout", customerId: "customer-2", text: "Two black mugs, total 24" };
const incoming: OrderRecord = { recordId: "receipt-1", orderId: "order-9", event: "receipt", customerId: "customer-2", text: "Receipt: two black mugs, total 24" };
const decision = decideDuplicate(incoming, [{ record: prior, score: 0.96 }]);
assert.deepEqual(decision, { action: "merge", recordId: "receipt-1", matchedRecordId: "checkout-1", score: 0.96 });
console.log("semantic dedupe decision passed");
