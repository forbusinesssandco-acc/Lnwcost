import { z } from "zod";
import { AiNotConfiguredError } from "@/lib/ai/provider";
import { ALL_MAPPABLE_FIELDS } from "@/lib/import/column-map";

const suggestionSchema = z.object({
  pairs: z.array(
    z.object({
      sourceIndex: z.number().int().nonnegative(),
      field: z.string().nullable(),
    }),
  ),
});

function aiConfig(): { base: string; key: string; model: string } {
  const base = process.env.AI_BASE_URL;
  const key = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!base || !key || !model) throw new AiNotConfiguredError();
  return { base: base.replace(/\/$/, ""), key, model };
}

async function complete(body: unknown): Promise<string> {
  const { base, key, model } = aiConfig();
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, temperature: 0, ...((body ?? {}) as object) }),
  });
  if (!response.ok) {
    await response.text();
    throw new Error("ai_failed");
  }
  const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error("ai_failed");
  return content;
}

/** Suggest app fields for unsure source headers only. One call per header group. */
export async function suggestColumnPairs(
  headers: { sourceIndex: number; sourceHeader: string }[],
  availableFields: readonly string[] = ALL_MAPPABLE_FIELDS,
): Promise<{ sourceIndex: number; field: string | null }[]> {
  if (headers.length === 0) return [];
  const fields = [...availableFields];
  const content = await complete({
    messages: [
      {
        role: "system",
        content:
          "Map spreadsheet column headers to app field names. Use only the provided field list or null. Prefer Thai procurement meaning. Never invent fields.",
      },
      {
        role: "user",
        content: JSON.stringify({
          headers: headers.map((item) => ({ index: item.sourceIndex, name: item.sourceHeader })),
          fields,
        }),
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "column_map_suggestions",
        strict: true,
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["pairs"],
          properties: {
            pairs: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["sourceIndex", "field"],
                properties: {
                  sourceIndex: { type: "integer" },
                  field: { type: ["string", "null"] },
                },
              },
            },
          },
        },
      },
    },
  });
  const parsed = suggestionSchema.parse(JSON.parse(content));
  const allowed = new Set(fields);
  return parsed.pairs.map((pair) => ({
    sourceIndex: pair.sourceIndex,
    field: pair.field && allowed.has(pair.field) ? pair.field : null,
  }));
}
