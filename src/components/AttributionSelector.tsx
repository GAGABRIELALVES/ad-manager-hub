/**
 * Janelas de atribuição válidas na Graph API v22.0.
 * Facebook removeu as janelas de 28 dias (28d_click, 28d_view) a partir da v18.0.
 */
export const VALID_ATTRIBUTION_WINDOWS = [
  "1d_click",
  "7d_click",
  "1d_view",
  "7d_view",
] as const;

export type AttributionWindow = (typeof VALID_ATTRIBUTION_WINDOWS)[number];

const DEFAULT_ATTRIBUTION = "7d_click,1d_view";

const ATTRIBUTION_OPTIONS = [
  { value: DEFAULT_ATTRIBUTION, label: "7d clique + 1d view (Padrão)" },
  { value: "1d_click", label: "1 dia clique" },
  { value: "7d_click", label: "7 dias clique" },
  { value: "1d_view", label: "1 dia view" },
  { value: "7d_view", label: "7 dias view" },
  { value: "7d_click,7d_view", label: "7d clique + 7d view" },
  { value: "1d_click,1d_view", label: "1d clique + 1d view" },
];

interface AttributionSelectorProps {
  value: string;
  onChange: (value: string) => void;
}

/**
 * Recebe uma string comma-separated, faz o split e filtra
 * apenas janelas válidas da API v22.0.
 */
export function parseAttributionWindows(raw: string): AttributionWindow[] {
  if (!raw) return ["7d_click", "1d_view"];

  const parsed = raw
    .split(/[,|]/)
    .map((s) => s.trim())
    .filter((s): s is AttributionWindow =>
      VALID_ATTRIBUTION_WINDOWS.includes(s as AttributionWindow)
    );

  return parsed.length > 0 ? parsed : ["7d_click", "1d_view"];
}

function normalizeAttributionValue(value: string): string {
  const normalized = parseAttributionWindows(value).join(",");
  return ATTRIBUTION_OPTIONS.some((opt) => opt.value === normalized)
    ? normalized
    : DEFAULT_ATTRIBUTION;
}

export function AttributionSelector({ value, onChange }: AttributionSelectorProps) {
  const safeValue = normalizeAttributionValue(value);

  return (
    <select
      value={safeValue}
      onChange={(e) => onChange(e.target.value)}
      className="flex h-10 w-[220px] items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50"
      aria-label="Atribuição"
    >
      {ATTRIBUTION_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
