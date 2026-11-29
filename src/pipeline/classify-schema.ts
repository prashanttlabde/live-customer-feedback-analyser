import { z } from "zod";
import { classificationSchema } from "@/schemas/classification";

export const batchItemSchema = classificationSchema.extend({
  n: z.number().int(),
});
export const batchSchema = z.object({ items: z.array(batchItemSchema) });

const UNSUPPORTED = [
  "$schema",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "minLength",
  "maxLength",
  "pattern",
];

function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node)
        .filter(([key]) => !UNSUPPORTED.includes(key))
        .map(([key, value]) => [key, strip(value)]),
    );
  }
  return node;
}

/** Strict-mode JSON Schema for a batch; `themes` is restricted to the live theme codes. */
export function batchJsonSchema(
  themeCodes: readonly string[],
): Record<string, unknown> {
  const schema = strip(z.toJSONSchema(batchSchema)) as {
    properties: { items: { items: { properties: Record<string, unknown> } } };
  };
  schema.properties.items.items.properties.themes = {
    type: "array",
    items: { type: "string", enum: [...themeCodes] },
  };
  return schema as unknown as Record<string, unknown>;
}
