import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { QueueToken, TokenStatus } from "../types/queue";

interface RegisterVisitorInput {
  visitorName: string;
  phone: string;
  serviceId: number;
}

interface DashboardStats {
  totalTokens: number;
  waitingVisitors: number;
  completedTokens: number;
  averageWaitMinutes: number | null;
  averageWaitLast7DaysMinutes: number | null;
  tokensPerHour: number[];
  currentlyServing: {
    tokenNumber: string;
    visitorName: string;
  } | null;
  recentActivity: {
    id: string;
    tokenNumber: string;
    visitorName: string;
    activity: string;
    status: string;
    occurredAt: string;
  }[];
}

interface QueueStatusSummary {
  waitingCount: number | null;
  estimatedWaitMinutes: number | null;
  servedToday: number | null;
}

type PublicApiStatus = "checking" | "connected" | "failed";

interface PublicQueueSnapshot {
  currentlyServing: QueueToken | null;
  upcomingTokens: QueueToken[];
  waitingCount: number | null;
  estimatedWaitMinutes: number | null;
  servedToday: number | null;
}

interface ServiceOption {
  id: number;
  name: string;
}

export interface TokenManagementFilters {
  fromDate: string;
  toDate: string;
  fromTime: string;
  toTime: string;
  status: "all" | "waiting" | "serving" | "completed" | "skipped";
  search: string;
}

interface QueueContextValue {
  tokens: QueueToken[];
  queueTokens: QueueToken[];
  services: ServiceOption[];
  isAdminLoggedIn: boolean;
  adminUsername: string | null;
  isLoading: boolean;
  isApiOnline: boolean;
  apiError: string | null;
  publicApiStatus: PublicApiStatus;
  publicQueueSnapshot: PublicQueueSnapshot | null;
  dashboardStats: DashboardStats | null;
  queueStatus: QueueStatusSummary;
  checkTokenStatus: (identifier: string) => Promise<QueueToken>;
  cancelWaitingToken: (id: string, mobile: string) => Promise<QueueToken>;
  clearApiError: () => void;
  refreshPublicQueue: () => Promise<void>;
  refreshAdminQueue: () => Promise<void>;
  loadServices: () => Promise<void>;
  loadAdminData: () => Promise<void>;
  loadTokenManagementData: (filters: TokenManagementFilters) => Promise<QueueToken[]>;
  registerVisitor: (input: RegisterVisitorInput) => Promise<QueueToken>;
  callNextToken: () => Promise<boolean>;
  callToken: (id: string) => Promise<boolean>;
  serveToken: (id: string) => Promise<boolean>;
  closeCurrentToken: (id: string) => Promise<boolean>;
  skipWaitingToken: (id: string) => Promise<boolean>;
  updateTokenStatus: (id: string, status: TokenStatus) => Promise<boolean>;
  updateTokenDetails: (id: string, updates: Partial<QueueToken>) => Promise<boolean>;
  loginAdmin: (username: string, password: string, rememberMe?: boolean) => Promise<boolean>;
  registerAdmin: (username: string, password: string) => Promise<boolean>;
  logoutAdmin: () => Promise<boolean>;
}

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
  pagination?: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  authenticated?: boolean;
  admin?: { id: number; username: string } | null;
  [key: string]: unknown;
}

function isApiEnvelope(value: unknown): value is ApiEnvelope<unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  return typeof (value as Record<string, unknown>).success === "boolean"
    && Object.prototype.hasOwnProperty.call(value, "data");
}

interface ApiToken {
  id: number | string;
  token_number: string;
  visitor_name: string;
  mobile?: string;
  service?: string;
  service_id?: number;
  status: string;
  created_at?: string | null;
  called_at?: string | null;
  completed_at?: string | null;
  skipped_at?: string | null;
  queue_position?: number | null;
  estimated_wait_minutes?: number | null;
}

interface PublicDisplayData {
  currently_serving: ApiToken | null;
  upcoming_tokens?: ApiToken[];
  waiting_tokens?: ApiToken[];
  waiting_visitors?: number;
  average_wait_minutes?: number | null;
  served_today?: number;
}

interface AdminQueueData {
  currently_serving: ApiToken | null;
  waiting_tokens: ApiToken[];
  waiting_visitors: number;
  today_tokens: ApiToken[];
}

class QueueApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "QueueApiError";
  }
}

const configuredApiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "")
  .trim()
  .replace(/\/+$/, "");
const API_BASE_URL = configuredApiBaseUrl || (import.meta.env.DEV ? "/backend/api" : "");

const QueueContext = createContext<QueueContextValue | null>(null);

async function requestApi<T>(
  endpoint: string,
  method = "GET",
  body?: Record<string, unknown>,
): Promise<ApiEnvelope<T>> {
  if (!API_BASE_URL) {
    throw new QueueApiError(
      "Could not connect to the PHP API: VITE_API_BASE_URL is not set for production. Set it in Vercel to the public PHP API URL, for example https://api.example.com/backend/api, then redeploy.",
      null,
    );
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/${endpoint}`, {
      method,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new QueueApiError(
      `Could not connect to the PHP API at ${API_BASE_URL}. Verify VITE_API_BASE_URL, VITE_BACKEND_ORIGIN, and that the PHP backend is running.`,
      null,
    );
  }

  let responseBody: unknown;
  try {
    responseBody = await response.json();
  } catch {
    const isProxyUnreachable = response.status === 502 || response.status === 503 || response.status === 504;
    throw new QueueApiError(
      isProxyUnreachable
        ? `Could not connect to the PHP API via ${API_BASE_URL}. Verify VITE_BACKEND_ORIGIN and that PHP is running at the configured backend origin.`
        : `The PHP API returned an invalid response (${response.status}).`,
      isProxyUnreachable ? null : response.status,
    );
  }

  if (!isApiEnvelope(responseBody)) {
    throw new QueueApiError(
      `The PHP API returned an invalid JSON response (${response.status}).`,
      response.status,
    );
  }

  const payload = responseBody as ApiEnvelope<T>;
  if (!response.ok || payload.success !== true) {
    throw new QueueApiError(
      payload.message || `The PHP API request failed (${response.status}).`,
      response.status,
    );
  }
  return payload;
}

function isConnectionError(error: unknown): error is QueueApiError {
  return error instanceof QueueApiError && error.status === null;
}

function statusFromApi(status: string): TokenStatus {
  if (status === "skipped" || status === "closed") return "closed";
  if (
    status === "waiting"
    || status === "serving"
    || status === "completed"
    || status === "cancelled"
  ) {
    return status;
  }
  throw new Error(`Unsupported token status returned by the PHP API: ${status}`);
}

function tokenFromApi(token: ApiToken): QueueToken {
  return {
    id: String(token.id),
    tokenNumber: token.token_number,
    visitorName: token.visitor_name,
    phone: token.mobile ?? "",
    purpose: token.service ?? "",
    counterName: "",
    status: statusFromApi(token.status),
    createdAt: token.created_at ?? "",
    ...(token.called_at ? { calledAt: token.called_at } : {}),
    ...(token.completed_at ? { completedAt: token.completed_at } : {}),
    ...(token.skipped_at ? { skippedAt: token.skipped_at } : {}),
    ...(token.service_id === undefined ? {} : { serviceId: token.service_id }),
    ...(token.queue_position == null ? {} : { queuePosition: token.queue_position }),
    ...(token.estimated_wait_minutes == null
      ? {}
      : { estimatedWaitMinutes: token.estimated_wait_minutes }),
  };
}

export function QueueProvider({ children }: { children: ReactNode }) {
  const [tokens, setTokens] = useState<QueueToken[]>([]);
  const [queueTokens, setQueueTokens] = useState<QueueToken[]>([]);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isApiOnline, setIsApiOnline] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [publicApiStatus, setPublicApiStatus] = useState<PublicApiStatus>("checking");
  const [publicQueueSnapshot, setPublicQueueSnapshot] = useState<PublicQueueSnapshot | null>(null);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [queueStatus, setQueueStatus] = useState<QueueStatusSummary>({
    waitingCount: null,
    estimatedWaitMinutes: null,
    servedToday: null,
  });

  const connected = () => {
    setIsApiOnline(true);
    setApiError(null);
  };

  const reportError = (error: unknown, fallbackMessage: string) => {
    const message = error instanceof Error ? error.message : fallbackMessage;
    setApiError(message);
    if (isConnectionError(error)) setIsApiOnline(false);
    return message;
  };

  const refreshPublicQueue = useCallback(async () => {
    try {
      const response = await requestApi<PublicDisplayData>("public_display.php");
      const data = response.data;
      const currentlyServing = data.currently_serving
        ? tokenFromApi(data.currently_serving)
        : null;
      const upcomingTokens = (data.upcoming_tokens ?? data.waiting_tokens ?? [])
        .map(tokenFromApi);
      const activeTokens = [
        ...(currentlyServing ? [currentlyServing] : []),
        ...upcomingTokens,
      ];
      const snapshot: PublicQueueSnapshot = {
        currentlyServing,
        upcomingTokens,
        waitingCount: data.waiting_visitors
          ?? upcomingTokens.filter((token) => token.status === "waiting").length,
        estimatedWaitMinutes: data.average_wait_minutes ?? null,
        servedToday: data.served_today ?? null,
      };
      setTokens(activeTokens);
      setPublicQueueSnapshot(snapshot);
      setPublicApiStatus("connected");
      setQueueStatus({
        waitingCount: snapshot.waitingCount,
        estimatedWaitMinutes: snapshot.estimatedWaitMinutes,
        servedToday: snapshot.servedToday,
      });
      connected();
    } catch (error) {
      setPublicQueueSnapshot(null);
      setPublicApiStatus("failed");
      reportError(error, "Unable to load public queue data.");
    }
  }, []);

  const refreshAdminQueue = useCallback(async () => {
    try {
      const response = await requestApi<AdminQueueData>("queue_control.php");
      const activeTokens = [
        ...(response.data.currently_serving
          ? [response.data.currently_serving]
          : []),
        ...response.data.waiting_tokens,
      ].map(tokenFromApi);
      setQueueTokens(response.data.today_tokens.map(tokenFromApi));
      setTokens(activeTokens);
      setQueueStatus((current) => ({
        ...current,
        waitingCount: response.data.waiting_visitors,
      }));
      connected();
    } catch (error) {
      reportError(error, "Unable to load the administrator queue.");
      if (error instanceof QueueApiError && error.status === 401) {
        setIsAdminLoggedIn(false);
      }
    }
  }, []);

  const loadServices = useCallback(async () => {
    try {
      const response = await requestApi<Array<{ id: number; service_name: string }>>(
        "services.php",
      );
      setServices(
        response.data.map((service) => ({
          id: service.id,
          name: service.service_name,
        })),
      );
    } catch (error) {
      reportError(error, "Unable to load services.");
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    try {
      const [tokenResponse, statsResponse, queueResponse] = await Promise.all([
        requestApi<ApiToken[]>("manage_tokens.php?status=all&queue_date=today&per_page=100"),
        requestApi<{
          total_tokens: number;
          waiting_visitors: number;
          completed_tokens: number;
          average_wait_minutes: number | null;
          average_wait_last_7_days_minutes: number | null;
          tokens_per_hour: number[];
          currently_serving: {
            token_number: string;
            visitor_name: string;
          } | null;
          recent_activity: {
            id: string;
            token_number: string;
            visitor_name: string;
            activity: string;
            status: string;
            occurred_at: string;
          }[];
        }>("dashboard_stats.php"),
        requestApi<AdminQueueData>("queue_control.php"),
      ]);
      setTokens(tokenResponse.data.map(tokenFromApi));
      setQueueTokens(queueResponse.data.today_tokens.map(tokenFromApi));
      setDashboardStats({
        totalTokens: statsResponse.data.total_tokens,
        waitingVisitors: statsResponse.data.waiting_visitors,
        completedTokens: statsResponse.data.completed_tokens,
        averageWaitMinutes: statsResponse.data.average_wait_minutes,
        averageWaitLast7DaysMinutes: statsResponse.data.average_wait_last_7_days_minutes,
        tokensPerHour: statsResponse.data.tokens_per_hour,
        currentlyServing: statsResponse.data.currently_serving
          ? {
              tokenNumber: statsResponse.data.currently_serving.token_number,
              visitorName: statsResponse.data.currently_serving.visitor_name,
            }
          : null,
        recentActivity: statsResponse.data.recent_activity.map((activity) => ({
          id: activity.id,
          tokenNumber: activity.token_number,
          visitorName: activity.visitor_name,
          activity: activity.activity,
          status: activity.status,
          occurredAt: activity.occurred_at,
        })),
      });
      setQueueStatus({
        waitingCount: statsResponse.data.waiting_visitors,
        estimatedWaitMinutes: statsResponse.data.average_wait_minutes,
        servedToday: statsResponse.data.completed_tokens,
      });
      connected();
    } catch (error) {
      reportError(error, "Unable to load administrator queue data.");
      if (error instanceof QueueApiError && error.status === 401) {
        setIsAdminLoggedIn(false);
        setAdminUsername(null);
      }
    }
  }, []);

  const loadTokenManagementData = useCallback(async (filters: TokenManagementFilters) => {
    const hasSearch = filters.search.trim() !== "";
    const params = new URLSearchParams({
      from_date: hasSearch ? "" : filters.fromDate,
      to_date: hasSearch ? "" : filters.toDate,
      from_time: filters.fromTime,
      to_time: filters.toTime,
      status: filters.status,
      search: filters.search.trim(),
      queue_date: "all",
      page: "1",
      per_page: "100",
    });

    try {
      const firstPage = await requestApi<ApiToken[]>(`manage_tokens.php?${params}`);
      const totalPages = firstPage.pagination?.total_pages ?? 1;
      const remainingPages: ApiToken[][] = [];
      for (let firstPageInBatch = 2; firstPageInBatch <= totalPages; firstPageInBatch += 5) {
        const pageNumbers = Array.from(
          { length: Math.min(5, totalPages - firstPageInBatch + 1) },
          (_, index) => firstPageInBatch + index,
        );
        const batch = await Promise.all(pageNumbers.map(async (page) => {
          const pageParams = new URLSearchParams(params);
          pageParams.set("page", String(page));
          const response = await requestApi<ApiToken[]>(`manage_tokens.php?${pageParams}`);
          return response.data;
        }));
        remainingPages.push(...batch);
      }
      connected();
      return [firstPage.data, ...remainingPages].flat().map(tokenFromApi);
    } catch (error) {
      reportError(error, "Unable to load filtered token records.");
      if (error instanceof QueueApiError && error.status === 401) {
        setIsAdminLoggedIn(false);
        setAdminUsername(null);
      }
      throw error;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      await Promise.all([refreshPublicQueue(), loadServices(), (async () => {
        try {
          const response = await requestApi<null>("admin_auth.php");
          if (active) {
            setIsAdminLoggedIn(response.authenticated === true);
            setAdminUsername(response.authenticated ? response.admin?.username ?? null : null);
            connected();
          }
        } catch (error) {
          if (active) reportError(error, "Unable to check administrator session.");
        }
      })()]);
      if (active) setIsLoading(false);
    };
    void initialize();
    return () => {
      active = false;
    };
  }, [loadServices, refreshPublicQueue]);

  const registerVisitor = async (input: RegisterVisitorInput) => {
    try {
      const response = await requestApi<ApiToken>("register_visitor.php", "POST", {
        visitor_name: input.visitorName,
        mobile: input.phone,
        service_id: input.serviceId,
      });
      const token = tokenFromApi(response.data);
      setTokens((current) => [...current.filter((item) => item.id !== token.id), token]);
      setQueueStatus((current) => ({
        ...current,
        waitingCount:
          current.waitingCount === null ? null : current.waitingCount + 1,
      }));
      connected();

      try {
        const statusResponse = await requestApi<ApiToken & {
          queue_position?: number | null;
          estimated_wait_minutes?: number | null;
        }>(`get_token_status.php?token_id=${encodeURIComponent(token.id)}`);
        const updatedToken = {
          ...tokenFromApi(statusResponse.data),
          phone: token.phone,
        };
        setQueueStatus((current) => ({
          ...current,
          waitingCount: updatedToken.queuePosition == null
            ? current.waitingCount
            : Math.max(current.waitingCount ?? 0, updatedToken.queuePosition),
          estimatedWaitMinutes:
            updatedToken.estimatedWaitMinutes ?? current.estimatedWaitMinutes,
        }));
        setTokens((current) =>
          current.map((item) => (item.id === updatedToken.id ? updatedToken : item)),
        );
        await refreshPublicQueue();
        return updatedToken;
      } catch (error) {
        reportError(error, "Token registered, but the latest status could not be loaded.");
        return token;
      }
    } catch (error) {
      reportError(error, "Unable to register visitor.");
      throw error;
    }
  };

  const checkTokenStatus = async (identifier: string) => {
    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier) {
      throw new Error("Enter a token number or token ID.");
    }

    const digits = trimmedIdentifier.replace(/\D/g, "");
    const isPhoneNumber =
      /^[+()\d\s.-]+$/.test(trimmedIdentifier) && digits.length >= 10;
    const parameter = isPhoneNumber
      ? "phone"
      : /^\d+$/.test(trimmedIdentifier)
        ? "token_id"
        : "token_number";
    try {
      const response = await requestApi<ApiToken>(
        `get_token_status.php?${parameter}=${encodeURIComponent(trimmedIdentifier)}`,
      );
      const token = tokenFromApi(response.data);
      setTokens((current) => [
        ...current.filter((item) => item.id !== token.id),
        token,
      ]);
      connected();
      return token;
    } catch (error) {
      reportError(error, "Unable to retrieve token status.");
      throw error;
    }
  };

  const cancelWaitingToken = async (id: string, mobile: string) => {
    const token = tokens.find((item) => item.id === id);
    try {
      const response = await requestApi<ApiToken>("cancel_token.php", "POST", {
        token_id: id,
        mobile,
      });
      const cancelledToken = {
        ...tokenFromApi(response.data),
        phone: token?.phone || mobile,
      };
      setTokens((current) => [
        ...current.filter((item) => item.id !== id),
        cancelledToken,
      ]);
      setQueueStatus((current) => ({
        ...current,
        waitingCount:
          current.waitingCount === null
            ? null
            : Math.max(0, current.waitingCount - 1),
      }));
      connected();
      await refreshPublicQueue();
      return cancelledToken;
    } catch (error) {
      reportError(error, "Unable to cancel token.");
      throw error;
    }
  };

  const callNextToken = async () => {
    try {
      await requestApi<ApiToken>("queue_control.php", "POST", { action: "call_next" });
      await loadAdminData();
      return true;
    } catch (error) {
      reportError(error, "Unable to call the next token.");
      return false;
    }
  };

  const callToken = async (id: string) => {
    try {
      await requestApi<ApiToken>("queue_control.php", "POST", {
        action: "call_token",
        token_id: id,
      });
      await loadAdminData();
      return true;
    } catch (error) {
      reportError(error, "Unable to call the selected token.");
      return false;
    }
  };

  const serveToken = async (id: string) => {
    try {
      await requestApi<ApiToken>("queue_control.php", "POST", {
        action: "serve",
        token_id: id,
      });
      await loadAdminData();
      return true;
    } catch (error) {
      reportError(error, "Unable to start serving the selected token.");
      return false;
    }
  };

  const closeCurrentToken = async (id: string) => {
    try {
      await requestApi<ApiToken>("queue_control.php", "PATCH", {
        action: "complete",
        token_id: id,
      });
      await loadAdminData();
      return true;
    } catch (error) {
      reportError(error, "Unable to close the active token.");
      return false;
    }
  };

  const skipWaitingToken = async (id: string) => {
    try {
      await requestApi<ApiToken>("queue_control.php", "PATCH", {
        action: "skip_waiting",
        token_id: id,
      });
      await loadAdminData();
      return true;
    } catch (error) {
      reportError(error, "Unable to skip the selected waiting token.");
      return false;
    }
  };

  const updateTokenStatus = async (id: string, status: TokenStatus) => {
    const token = tokens.find((item) => item.id === id);
    if (status !== "completed" && status !== "closed") {
      setApiError("The PHP API only supports completing or skipping a token that is currently serving.");
      return false;
    }
    if (!token || token.status !== "serving") {
      setApiError("Only a currently serving token can be completed or skipped.");
      return false;
    }
    const action = status === "completed" ? "complete" : "skip";

    try {
      await requestApi<ApiToken>("queue_control.php", "PATCH", {
        action,
        token_id: id,
      });
      await loadAdminData();
      return true;
    } catch (error) {
      reportError(error, "Unable to update token status.");
      return false;
    }
  };

  const updateTokenDetails = async (id: string, updates: Partial<QueueToken>) => {
    const token = tokens.find((item) => item.id === id);
    if (!token) return false;

    try {
      const response = await requestApi<ApiToken>("edit_closed_token.php", "PATCH", {
        token_id: id,
        visitor_name: updates.visitorName ?? token.visitorName,
        mobile: updates.phone ?? token.phone,
        service: updates.purpose ?? token.purpose,
      });
      const updatedToken = tokenFromApi(response.data);
      setTokens((current) =>
        current.map((item) => (item.id === id ? updatedToken : item)),
      );
      connected();
      return true;
    } catch (error) {
      reportError(error, "Unable to edit closed token.");
      return false;
    }
  };

  const loginAdmin = async (
    username: string,
    password: string,
    rememberMe = false,
  ) => {
    try {
      const response = await requestApi<null>("admin_auth.php", "POST", {
        action: "login",
        username,
        password,
        remember_me: rememberMe,
      });
      setIsAdminLoggedIn(true);
      setAdminUsername(response.admin?.username ?? username);
      connected();
      return true;
    } catch (error) {
      reportError(error, "Unable to sign in.");
      setIsAdminLoggedIn(false);
      setAdminUsername(null);
      return false;
    }
  };

  const registerAdmin = async (username: string, password: string) => {
    try {
      const response = await requestApi<null>("admin_auth.php", "POST", {
        action: "register",
        username,
        password,
      });
      setIsAdminLoggedIn(true);
      setAdminUsername(response.admin?.username ?? username);
      connected();
      return true;
    } catch (error) {
      reportError(error, "Unable to create account.");
      return false;
    }
  };

  const logoutAdmin = async () => {
    try {
      await requestApi<unknown>("admin_auth.php", "POST", { action: "logout" });
      setIsAdminLoggedIn(false);
      setAdminUsername(null);
      connected();
      return true;
    } catch (error) {
      reportError(error, "Unable to sign out.");
      return false;
    }
  };

  const clearApiError = () => setApiError(null);

  return (
    <QueueContext.Provider
      value={{
        tokens,
        queueTokens,
        services,
        isAdminLoggedIn,
        adminUsername,
        isLoading,
        isApiOnline,
        apiError,
        publicApiStatus,
        publicQueueSnapshot,
        dashboardStats,
        queueStatus,
        checkTokenStatus,
        cancelWaitingToken,
        clearApiError,
        refreshPublicQueue,
        refreshAdminQueue,
        loadServices,
        loadAdminData,
        loadTokenManagementData,
        registerVisitor,
        callNextToken,
        callToken,
        serveToken,
        closeCurrentToken,
        skipWaitingToken,
        updateTokenStatus,
        updateTokenDetails,
        loginAdmin,
        registerAdmin,
        logoutAdmin,
      }}
    >
      {children}
    </QueueContext.Provider>
  );
}

export function useQueue() {
  const context = useContext(QueueContext);
  if (!context) throw new Error("useQueue must be used within QueueProvider");
  return context;
}
