import { useState, useMemo } from "react";
import { listCustomAudiences, type CustomAudience } from "@/lib/facebook-api/audiences";
import { useQuery } from "@tanstack/react-query";
import { STALE_TIMES } from "@/lib/queryKeys";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Search, X, Users, UserMinus } from "lucide-react";

interface AudienceSelectorProps {
  accountId: string;
  selectedInclude: string[];
  selectedExclude: string[];
  onIncludeChange: (ids: string[]) => void;
  onExcludeChange: (ids: string[]) => void;
}

function formatAudienceSize(n?: number): string {
  if (!n) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toLocaleString("pt-BR");
}

export function AudienceSelector({
  accountId,
  selectedInclude,
  selectedExclude,
  onIncludeChange,
  onExcludeChange,
}: AudienceSelectorProps) {
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["custom-audiences", accountId],
    queryFn: () => listCustomAudiences(accountId, { limit: 200 }),
    enabled: !!accountId,
    staleTime: STALE_TIMES.SLOW_CHANGING,
  });

  const audiences = data?.data || [];

  const filtered = useMemo(() => {
    if (!search) return audiences;
    const q = search.toLowerCase();
    return audiences.filter((a) => a.name.toLowerCase().includes(q));
  }, [audiences, search]);

  const includeMap = useMemo(() => new Set(selectedInclude), [selectedInclude]);
  const excludeMap = useMemo(() => new Set(selectedExclude), [selectedExclude]);

  const getAudienceName = (id: string) =>
    audiences.find((a) => a.id === id)?.name || id;

  const toggleInclude = (audience: CustomAudience) => {
    if (includeMap.has(audience.id)) {
      onIncludeChange(selectedInclude.filter((id) => id !== audience.id));
    } else {
      onExcludeChange(selectedExclude.filter((id) => id !== audience.id));
      onIncludeChange([...selectedInclude, audience.id]);
    }
  };

  const toggleExclude = (audience: CustomAudience) => {
    if (excludeMap.has(audience.id)) {
      onExcludeChange(selectedExclude.filter((id) => id !== audience.id));
    } else {
      onIncludeChange(selectedInclude.filter((id) => id !== audience.id));
      onExcludeChange([...selectedExclude, audience.id]);
    }
  };

  return (
    <div className="space-y-3">
      <Label>Públicos Personalizados</Label>

      {/* Selected badges */}
      {(selectedInclude.length > 0 || selectedExclude.length > 0) && (
        <div className="space-y-2">
          {selectedInclude.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Users className="h-3 w-3" /> Incluir:
              </span>
              {selectedInclude.map((id) => (
                <Badge key={id} variant="secondary" className="gap-1 text-green-700 bg-green-50 border-green-200">
                  {getAudienceName(id)}
                  <X className="h-3 w-3 cursor-pointer" onClick={() => onIncludeChange(selectedInclude.filter((i) => i !== id))} />
                </Badge>
              ))}
            </div>
          )}
          {selectedExclude.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <UserMinus className="h-3 w-3" /> Excluir:
              </span>
              {selectedExclude.map((id) => (
                <Badge key={id} variant="secondary" className="gap-1 text-red-700 bg-red-50 border-red-200">
                  {getAudienceName(id)}
                  <X className="h-3 w-3 cursor-pointer" onClick={() => onExcludeChange(selectedExclude.filter((i) => i !== id))} />
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Buscar públicos personalizados..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Audience list */}
      <div className="border rounded-md max-h-48 overflow-y-auto">
        {isLoading ? (
          <p className="text-sm text-muted-foreground p-3">Carregando públicos...</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground p-3">
            {audiences.length === 0 ? "Nenhum público personalizado encontrado" : "Sem resultados para a busca"}
          </p>
        ) : (
          filtered.map((a) => {
            const isIncluded = includeMap.has(a.id);
            const isExcluded = excludeMap.has(a.id);
            return (
              <div
                key={a.id}
                className="flex items-center justify-between px-3 py-2 hover:bg-muted border-b last:border-b-0"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate">{a.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.subtype} · {formatAudienceSize((a as any).approximate_count)} pessoas
                  </p>
                </div>
                <div className="flex gap-1 ml-2 shrink-0">
                  <button
                    type="button"
                    className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                      isIncluded
                        ? "bg-green-100 text-green-700 border border-green-300"
                        : "bg-muted text-muted-foreground hover:bg-green-50 hover:text-green-700"
                    }`}
                    onClick={() => toggleInclude(a)}
                    title="Incluir público"
                  >
                    <Users className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                      isExcluded
                        ? "bg-red-100 text-red-700 border border-red-300"
                        : "bg-muted text-muted-foreground hover:bg-red-50 hover:text-red-700"
                    }`}
                    onClick={() => toggleExclude(a)}
                    title="Excluir público"
                  >
                    <UserMinus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
