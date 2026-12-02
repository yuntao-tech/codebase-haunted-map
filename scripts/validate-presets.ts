import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  CastleBlueprintBaseSchema,
  CastleBlueprintSchema,
  countChineseLength,
  countEnglishWords,
} from "../src/lib/schema";

const PRESETS_DIR = path.resolve(process.cwd(), "public/presets");
const REQUIRED_PRESETS = [
  "legacy-shop-api.json",
  "clean-saas-kit.json",
  "agent-workflow-hub.json",
];

function main(): void {
  // Also verify JSON Schema export stays compatible with Zod v4 structured output
  const jsonSchema = z.toJSONSchema(CastleBlueprintBaseSchema);
  if (!jsonSchema || typeof jsonSchema !== "object") {
    throw new Error("Failed to derive JSON Schema from CastleBlueprintBaseSchema.");
  }

  const files = readdirSync(PRESETS_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const missing = REQUIRED_PRESETS.filter((name) => !files.includes(name));
  if (missing.length > 0) {
    console.error(`❌ Missing required preset files: ${missing.join(", ")}`);
    process.exit(1);
  }

  let hasErrors = false;

  for (const file of files) {
    const fullPath = path.join(PRESETS_DIR, file);
    try {
      const raw = readFileSync(fullPath, "utf-8");
      const parsedJson: unknown = JSON.parse(raw);
      const blueprint = CastleBlueprintSchema.parse(parsedJson);

      const hauntedRooms = blueprint.rooms.filter(
        (r) => r.status === "haunted" || r.isNewGhostInPr,
      );
      const circularCorridors = blueprint.corridors.filter(
        (c) => c.bidirectionalCircular,
      );

      console.log(
        `✅ ${file} (${blueprint.repoFullName}) — ` +
          `${blueprint.wings.length} wings, ${blueprint.rooms.length} rooms ` +
          `(${hauntedRooms.length} ghost/PR specs), ${circularCorridors.length} circular deadlock(s)`,
      );

      for (const room of hauntedRooms) {
        if (room.ghostRoast) {
          console.log(
            `   👻 ${room.id}: en=${countEnglishWords(room.ghostRoast.en)}w, zh=${countChineseLength(room.ghostRoast.zh)}c, slug=${room.kiroSpec?.slug}`,
          );
        }
      }
    } catch (error) {
      hasErrors = true;
      console.error(`❌ Validation failed for ${file}:`);
      if (error instanceof z.ZodError) {
        for (const issue of error.issues) {
          console.error(`   - [${issue.path.join(".")}] ${issue.message}`);
        }
      } else {
        console.error(`   - ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  if (hasErrors) {
    process.exit(1);
  }

  console.log(`\n🏆 All ${files.length} preset blueprints passed CastleBlueprintSchema validation!`);
}

main();
