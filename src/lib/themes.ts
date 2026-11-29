import { readFileSync } from "node:fs";
import { z } from "zod";

const themeFileSchema = z.object({
  version: z.string(),
  themes: z.array(
    z.object({
      code: z.string().regex(/^T\d{2}$/),
      label: z.string(),
      description: z.string(),
      outOfBounds: z.boolean(),
    }),
  ),
});

export type ThemeFile = z.infer<typeof themeFileSchema>;

export function loadThemes(path = "prompts/themes.v1.json"): ThemeFile {
  return themeFileSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}

export function themeListForPrompt(file: ThemeFile): string {
  return file.themes
    .map((t) => `${t.code} ${t.label}: ${t.description}`)
    .join("\n");
}
