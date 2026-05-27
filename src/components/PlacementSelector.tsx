import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

export interface PlacementConfig {
  publisher_platforms: string[];
  facebook_positions: string[];
  instagram_positions: string[];
  audience_network_positions: string[];
  messenger_positions: string[];
}

export const DEFAULT_PLACEMENTS: PlacementConfig = {
  publisher_platforms: ["facebook", "instagram", "audience_network", "messenger"],
  facebook_positions: ["feed", "story", "reel", "instream_video", "search", "marketplace"],
  instagram_positions: ["stream", "story", "reels", "explore"],
  audience_network_positions: ["classic", "rewarded_video"],
  messenger_positions: ["messenger_home", "story"],
};

const PLACEMENT_GROUPS = [
  {
    platform: "facebook",
    label: "Facebook",
    positions: [
      { value: "feed", label: "Feed" },
      { value: "story", label: "Stories" },
      { value: "reel", label: "Reels" },
      { value: "instream_video", label: "In-Stream" },
      { value: "search", label: "Search" },
      { value: "marketplace", label: "Marketplace" },
    ],
    positionKey: "facebook_positions" as const,
  },
  {
    platform: "instagram",
    label: "Instagram",
    positions: [
      { value: "stream", label: "Feed" },
      { value: "story", label: "Stories" },
      { value: "reels", label: "Reels" },
      { value: "explore", label: "Explore" },
    ],
    positionKey: "instagram_positions" as const,
  },
  {
    platform: "audience_network",
    label: "Audience Network",
    positions: [
      { value: "classic", label: "Native/Banner" },
      { value: "rewarded_video", label: "Video Recompensado" },
    ],
    positionKey: "audience_network_positions" as const,
  },
  {
    platform: "messenger",
    label: "Messenger",
    positions: [
      { value: "messenger_home", label: "Inbox" },
      { value: "story", label: "Stories" },
    ],
    positionKey: "messenger_positions" as const,
  },
];

interface PlacementSelectorProps {
  isAutomatic: boolean;
  onAutomaticChange: (auto: boolean) => void;
  placements: PlacementConfig;
  onPlacementsChange: (placements: PlacementConfig) => void;
}

export function PlacementSelector({ isAutomatic, onAutomaticChange, placements, onPlacementsChange }: PlacementSelectorProps) {
  const togglePosition = (positionKey: keyof PlacementConfig, value: string, platform: string) => {
    const current = placements[positionKey];
    const updated = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];

    const newPlacements = { ...placements, [positionKey]: updated };

    // Update publisher_platforms based on which groups have positions selected
    const activePlatforms = PLACEMENT_GROUPS
      .filter((g) => newPlacements[g.positionKey].length > 0)
      .map((g) => g.platform);
    newPlacements.publisher_platforms = activePlatforms;

    onPlacementsChange(newPlacements);
  };

  const toggleAllGroup = (group: typeof PLACEMENT_GROUPS[number], checked: boolean) => {
    const newPlacements = { ...placements };
    newPlacements[group.positionKey] = checked ? group.positions.map((p) => p.value) : [];

    const activePlatforms = PLACEMENT_GROUPS
      .filter((g) => newPlacements[g.positionKey].length > 0)
      .map((g) => g.platform);
    newPlacements.publisher_platforms = activePlatforms;

    onPlacementsChange(newPlacements);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Switch checked={isAutomatic} onCheckedChange={onAutomaticChange} />
        <Label>{isAutomatic ? "Posicionamentos Automáticos (Advantage+)" : "Posicionamentos Manuais"}</Label>
      </div>

      {!isAutomatic && (
        <div className="space-y-4 rounded-lg border p-4">
          {PLACEMENT_GROUPS.map((group) => {
            const allChecked = group.positions.every((p) => placements[group.positionKey].includes(p.value));
            const someChecked = group.positions.some((p) => placements[group.positionKey].includes(p.value));

            return (
              <div key={group.platform} className="space-y-2">
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={allChecked}
                    ref={undefined}
                    onCheckedChange={(checked) => toggleAllGroup(group, !!checked)}
                    className={someChecked && !allChecked ? "opacity-50" : ""}
                  />
                  <Label className="font-medium">{group.label}</Label>
                </div>
                <div className="grid grid-cols-3 gap-2 pl-6">
                  {group.positions.map((pos) => (
                    <div key={pos.value} className="flex items-center gap-2">
                      <Checkbox
                        checked={placements[group.positionKey].includes(pos.value)}
                        onCheckedChange={() => togglePosition(group.positionKey, pos.value, group.platform)}
                      />
                      <Label className="text-sm font-normal">{pos.label}</Label>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
