import agentWorkflowHubRaw from "../../public/presets/agent-workflow-hub.json";
import cleanSaasKitRaw from "../../public/presets/clean-saas-kit.json";
import legacyShopApiRaw from "../../public/presets/legacy-shop-api.json";
import { HauntedMapWorkbench } from "@/components/hud/HauntedMapWorkbench";
import {
  computeCastleGeometry,
  type CastleLayoutGeometry,
} from "@/lib/elk-layout";
import type { PresetId } from "@/lib/i18n";
import { CastleBlueprintSchema, type CastleBlueprint } from "@/lib/schema";

const STATIC_PRESETS: Record<PresetId, CastleBlueprint> = {
  "legacy-shop-api": CastleBlueprintSchema.parse(legacyShopApiRaw),
  "clean-saas-kit": CastleBlueprintSchema.parse(cleanSaasKitRaw),
  "agent-workflow-hub": CastleBlueprintSchema.parse(agentWorkflowHubRaw),
};

async function getInitialPresetGeometries(): Promise<
  Record<PresetId, CastleLayoutGeometry>
> {
  "use cache";
  const [legacyGeo, saasGeo, agentGeo] = await Promise.all([
    computeCastleGeometry(STATIC_PRESETS["legacy-shop-api"]),
    computeCastleGeometry(STATIC_PRESETS["clean-saas-kit"]),
    computeCastleGeometry(STATIC_PRESETS["agent-workflow-hub"]),
  ]);

  return {
    "legacy-shop-api": legacyGeo,
    "clean-saas-kit": saasGeo,
    "agent-workflow-hub": agentGeo,
  };
}

export default async function HomePage() {
  const initialGeometries = await getInitialPresetGeometries();

  return (
    <HauntedMapWorkbench
      presets={STATIC_PRESETS}
      initialGeometries={initialGeometries}
    />
  );
}
