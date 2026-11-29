import { z } from "zod";
import themesJson from "../../prompts/themes.v1.json";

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

/** The theme list is bundled at build time, so it is available on every deployment target. */
export function loadThemes(): ThemeFile {
  return themeFileSchema.parse(themesJson);
}

export function themeListForPrompt(file: ThemeFile): string {
  return file.themes
    .map((t) => `${t.code} ${t.label}: ${t.description}`)
    .join("\n");
}
