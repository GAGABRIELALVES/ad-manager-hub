import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Layers, Facebook } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useAuthStore, type AdAccount } from "@/store/useAuthStore";
import { listAdAccounts } from "@/lib/facebook-api/accounts";
import { STALE_TIMES } from "@/lib/queryKeys";

interface AccountSelectorProps {
  className?: string;
}

export function AccountSelector({ className }: AccountSelectorProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const {
    token,
    selectedAccount,
    isAllAccounts,
    setSelectedAccount,
    setAllAccounts,
    setAccounts,
  } = useAuthStore();

  const { data, isLoading } = useQuery({
    queryKey: ["ad-accounts-list"],
    queryFn: listAdAccounts,
    enabled: !!token,
    staleTime: STALE_TIMES?.STANDARD ?? 5 * 60 * 1000,
  });

  const accounts: AdAccount[] = (data || []).map((a: any) => ({
    id: a.id,
    name: a.name,
    account_id: a.account_id,
    currency: a.currency,
    timezone_name: a.timezone_name,
    account_status: a.account_status,
  }));

  useEffect(() => {
    if (accounts.length > 0) setAccounts(accounts);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const triggerLabel = isAllAccounts
    ? `Todas as contas${accounts.length ? ` (${accounts.length})` : ""}`
    : selectedAccount
      ? `${selectedAccount.name}`
      : "Selecionar conta";

  const triggerSubLabel = !isAllAccounts && selectedAccount
    ? `act_${selectedAccount.account_id}`
    : null;

  if (!token) return null;

  if (!isLoading && accounts.length === 0) {
    return (
      <Button
        variant="outline"
        size="sm"
        className={cn("gap-2", className)}
        onClick={() => navigate("/settings")}
      >
        <Facebook className="h-4 w-4 text-primary" />
        Conectar conta da Meta
      </Button>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "min-w-[240px] max-w-[320px] justify-between gap-2 glass border-border/60",
            className
          )}
        >
          <span className="flex items-center gap-2 min-w-0 flex-1">
            {isAllAccounts ? (
              <Layers className="h-4 w-4 shrink-0 text-primary" />
            ) : (
              <Facebook className="h-4 w-4 shrink-0 text-primary" />
            )}
            <span className="flex flex-col items-start min-w-0">
              <span className="truncate text-xs font-medium leading-tight w-full text-left">
                {triggerLabel}
              </span>
              {triggerSubLabel && (
                <span className="truncate text-[10px] text-muted-foreground leading-tight w-full text-left">
                  {triggerSubLabel}
                </span>
              )}
            </span>
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[340px] p-0"
        align="start"
        sideOffset={6}
      >
        <Command shouldFilter>
          <CommandInput placeholder="Buscar conta..." />
          <CommandList className="max-h-[320px]">
            {isLoading ? (
              <div className="p-2 space-y-2">
                {[...Array(4)].map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : (
              <>
                <CommandEmpty>Nenhuma conta encontrada.</CommandEmpty>
                <CommandGroup>
                  <CommandItem
                    value="todas as contas"
                    onSelect={() => {
                      setAllAccounts(true);
                      setOpen(false);
                    }}
                    className="gap-2"
                  >
                    <Layers className="h-4 w-4 text-primary shrink-0" />
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-sm font-medium">Todas as contas</span>
                      <span className="text-[11px] text-muted-foreground">
                        Dados agregados ({accounts.length} contas)
                      </span>
                    </div>
                    <Check
                      className={cn(
                        "h-4 w-4 shrink-0",
                        isAllAccounts ? "opacity-100" : "opacity-0"
                      )}
                    />
                  </CommandItem>
                </CommandGroup>
                <CommandGroup heading="Contas">
                  {accounts.map((acc) => {
                    const active =
                      !isAllAccounts && selectedAccount?.id === acc.id;
                    return (
                      <CommandItem
                        key={acc.id}
                        value={`${acc.name} ${acc.account_id}`}
                        onSelect={() => {
                          setSelectedAccount(acc);
                          setOpen(false);
                        }}
                        className="gap-2"
                      >
                        <Facebook className="h-4 w-4 text-primary shrink-0" />
                        <div className="flex flex-col min-w-0 flex-1">
                          <span className="text-sm font-medium truncate">
                            {acc.name}
                          </span>
                          <span className="text-[11px] text-muted-foreground truncate">
                            act_{acc.account_id}
                          </span>
                        </div>
                        <Check
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active ? "opacity-100" : "opacity-0"
                          )}
                        />
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
