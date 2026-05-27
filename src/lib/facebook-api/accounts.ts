import { graphGet, fetchNode, fetchPaginationUrl } from "./graphClient";

interface AdAccountsResponse {
  data: AdAccountResponse[];
  paging?: PagingResponse;
}

interface PermissionsResponse {
  data: Array<{ permission: string; status: string }>;
}

interface BusinessesResponse {
  data: Array<{ id: string; name?: string }>;
  paging?: PagingResponse;
}

interface PagingResponse {
  next?: string;
}

interface PaginatedResponse<T = unknown> {
  data: T[];
  paging?: PagingResponse;
}

interface AdAccountResponse {
  id: string;
  account_id: string;
  name: string;
  account_status: number;
  currency: string;
  timezone_name: string;
  balance?: string;
  amount_spent?: string;
  business_name?: string;
  spend_cap?: string;
  disable_reason?: number;
  funding_source_details?: unknown;
  min_daily_budget?: string;
  [key: string]: unknown;
}

const DEFAULT_FIELDS = [
  "name", "account_id", "id", "account_status",
  "currency", "timezone_name", "balance", "amount_spent",
];

async function fetchAllPages<T extends PaginatedResponse>(
  path: string,
  params: Record<string, unknown> = {}
): Promise<T["data"]> {
  const firstPage = await graphGet<T>(path, { limit: 100, ...params });
  const allItems = [...(firstPage.data || [])] as T["data"];
  let nextUrl = firstPage.paging?.next;

  while (nextUrl) {
    const page = await fetchPaginationUrl<T>(nextUrl);
    allItems.push(...(page.data || []) as T["data"]);
    nextUrl = page.paging?.next;
  }

  return allItems;
}

async function verifyAdAccountPermissions(): Promise<Set<string>> {
  const permissions = await fetchAllPages<PermissionsResponse>("me/permissions");
  const granted = new Set(
    permissions
      .filter((item) => item.status === "granted")
      .map((item) => item.permission)
  );
  const missing = ["ads_read", "business_management"].filter((permission) => !granted.has(permission));

  console.log(
    `[Meta Ads API] Permissões concedidas relevantes: ads_read=${granted.has("ads_read")}, business_management=${granted.has("business_management")}, ads_management=${granted.has("ads_management")}.`
  );
  if (missing.length > 0) {
    console.warn(`[Meta Ads API] Permissões ausentes para listagem completa: ${missing.join(", ")}.`);
  }
  return granted;
}

async function listBusinessManagerAdAccounts(): Promise<AdAccountResponse[]> {
  const businesses = await fetchAllPages<BusinessesResponse>("me/businesses", { fields: ["id", "name"] });
  const accountLists = await Promise.all(
    businesses.flatMap((business) => [
      fetchAllPages<AdAccountsResponse>(`${business.id}/owned_ad_accounts`, { fields: DEFAULT_FIELDS }).catch((error) => {
        console.warn(`[Meta Ads API] Falha ao buscar owned_ad_accounts do BM ${business.id}:`, error);
        return [];
      }),
      fetchAllPages<AdAccountsResponse>(`${business.id}/client_ad_accounts`, { fields: DEFAULT_FIELDS }).catch((error) => {
        console.warn(`[Meta Ads API] Falha ao buscar client_ad_accounts do BM ${business.id}:`, error);
        return [];
      }),
    ])
  );

  return accountLists.flat();
}

function dedupeAdAccounts(accounts: AdAccountResponse[]): AdAccountResponse[] {
  const byId = new Map<string, AdAccountResponse>();
  accounts.forEach((account) => {
    const key = account.id || account.account_id;
    if (key && !byId.has(key)) byId.set(key, account);
  });
  return Array.from(byId.values());
}

export async function listAdAccounts(): Promise<AdAccountResponse[]> {
  const grantedPermissions = await verifyAdAccountPermissions();

  const directAccounts = await fetchAllPages<AdAccountsResponse>("me/adaccounts", {
    fields: DEFAULT_FIELDS,
  });
  console.log(`[Meta Ads API] Endpoint me/adaccounts retornou ${directAccounts.length} conta(s) no total.`);

  const businessAccounts = grantedPermissions.has("business_management")
    ? await listBusinessManagerAdAccounts()
    : [];
  console.log(`[Meta Ads API] Endpoints Business Manager retornaram ${businessAccounts.length} conta(s) no total.`);

  const rawAccounts = [...directAccounts, ...businessAccounts];
  console.log(`[Meta Ads API] Total bruto retornado pela API antes de qualquer processamento: ${rawAccounts.length} conta(s).`);

  const accounts = dedupeAdAccounts(rawAccounts);
  console.log(`[Meta Ads API] Total após deduplicação por id/account_id: ${accounts.length} conta(s).`);

  return accounts;
}

export async function getAdAccountDetails(actId: string, fields?: string[]): Promise<AdAccountResponse> {
  return fetchNode(actId, {
    fields: fields || DEFAULT_FIELDS,
  });
}

const BILLING_FIELDS = [
  "name", "account_id", "account_status", "disable_reason",
  "funding_source_details", "spend_cap", "amount_spent", "balance",
  "currency", "timezone_name", "business_name", "min_daily_budget",
];

export async function getAccountBilling(actId: string): Promise<AdAccountResponse> {
  return fetchNode(actId, { fields: BILLING_FIELDS });
}
