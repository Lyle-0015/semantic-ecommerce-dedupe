import { z } from "zod";

export const orderRecordSchema = z.object({
  recordId: z.string().min(1),
  orderId: z.string().min(1),
  event: z.enum(["checkout", "fulfillment", "receipt", "customer_update"]),
  customerId: z.string().min(1),
  text: z.string().min(1),
  amount: z.number().nonnegative().optional()
});

export type OrderRecord = z.infer<typeof orderRecordSchema>;

export type SimilarRecord = {
  record: OrderRecord;
  score: number;
};

export type DedupeDecision = {
  action: "merge" | "keep";
  recordId: string;
  matchedRecordId?: string;
  score: number;
};

export function decideDuplicate(input: OrderRecord, matches: SimilarRecord[], threshold = 0.92): DedupeDecision {
  const sameOrder = matches
    .filter((match) => match.record.customerId === input.customerId && match.record.orderId === input.orderId)
    .sort((a, b) => b.score - a.score)[0];
  if (sameOrder && sameOrder.score >= threshold) {
    return { action: "merge", recordId: input.recordId, matchedRecordId: sameOrder.record.recordId, score: sameOrder.score };
  }
  return { action: "keep", recordId: input.recordId, score: sameOrder?.score ?? 0 };
}
