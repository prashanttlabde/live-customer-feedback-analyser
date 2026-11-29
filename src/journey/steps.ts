import { z } from "zod";
import stepsJson from "../../prompts/journey.v1.json";

const fileSchema = z.object({
  version: z.string(),
  steps: z.array(
    z.object({
      code: z.string().regex(/^S\d{2}$/),
      label: z.string(),
      detail: z.string(),
      metricPhase: z.enum([
        "acquisition",
        "booking_and_delivery",
        "post_service_and_return",
        "cross_cutting",
      ]),
    }),
  ),
});

export type JourneyStep = z.infer<typeof fileSchema>["steps"][number];
export type MetricPhase = JourneyStep["metricPhase"];

const parsed = fileSchema.parse(stepsJson);

export const JOURNEY_VERSION = parsed.version;
export const STEPS: readonly JourneyStep[] = parsed.steps;
export const STEP_CODES: readonly string[] = STEPS.map((s) => s.code);
export const UNASSIGNED = "unassigned";

export const PHASE_LABEL: Record<MetricPhase, string> = {
  acquisition: "Acquisition",
  booking_and_delivery: "Booking and delivery",
  post_service_and_return: "Post-service and return",
  cross_cutting: "Cross-cutting",
};

export function stepsForPrompt(): string {
  return STEPS.map((s) => `${s.code} ${s.label} (${s.detail})`).join("\n");
}
