import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { adminResources, type AdminNotificationDto } from "@/services/adminResources";
import { subscribeToAdminOrderEvents } from "@/services/commerceApi";
import { useAdminAuth } from "@/contexts/AdminAuthContext";
import { useVisibilityInterval } from "@/lib/useVisibilityInterval";
import { primeOrderAlertSound } from "@/lib/orderAlertSound";
import { serverNow } from "@/lib/serverTime";
import { canSeeCustomerReplies } from "@/lib/replyAlertAccess";

const ALERT_MAX_AGE_MS = 24 * 60 * 60_000;
const POLL_INTERVAL_MS = 60_000;
const ALERT_TYPES = new Set(["REFUND_REQUESTED", "ORDER_COMPLAINT", "CUSTOMER_REPLY"]);
const ACK_KEY = "moments.returnAlerts.ack";
const ACK_CAP = 200;

function loadAcked(): string[] {
  try {
    const raw = window.localStorage.getItem(ACK_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function saveAcked(ids: string[]) {
  try {
    window.localStorage.setItem(ACK_KEY, JSON.stringify(ids.slice(-ACK_CAP)));
  } catch {
    /* storage unavailable: the alert just may repeat after a reload */
  }
}

interface AdminReturnAlertsContextValue {
  /** Unread return/refund/cancellation requests and complaints nobody has acknowledged yet. */
  returnAlerts: AdminNotificationDto[];
  acknowledgeReturns: () => void;
}

const AdminReturnAlertsContext = createContext<AdminReturnAlertsContextValue | undefined>(undefined);

export function AdminReturnAlertsProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user, hasPermission } = useAdminAuth();
  const canSeeReplies = canSeeCustomerReplies(user, hasPermission);
  const [allAlerts, setReturnAlerts] = useState<AdminNotificationDto[]>([]);
  const seenRef = useRef<Set<string>>(new Set());
  const inflight = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;
    if (inflight.current) return inflight.current;
    const p = (async () => {
      try {
        const res = await adminResources.notifications.list();
        const acked = new Set(loadAcked());
        const fresh = (res.content ?? []).filter(
          (n) =>
            ALERT_TYPES.has(n.type) &&
            !n.read &&
            !acked.has(n.id) &&
            !seenRef.current.has(n.id) &&
            serverNow() - new Date(n.createdAt).getTime() < ALERT_MAX_AGE_MS,
        );
        for (const n of res.content ?? []) seenRef.current.add(n.id);
        if (fresh.length > 0) {
          fresh.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
          setReturnAlerts((prev) => [...prev, ...fresh]);
        }
      } catch (err) {
        console.warn("Return alert check failed", err);
      } finally {
        inflight.current = null;
      }
    })();
    inflight.current = p;
    return p;
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      seenRef.current = new Set();
      setReturnAlerts([]);
      return;
    }
    void refresh();
  }, [isAuthenticated, refresh]);

  useVisibilityInterval(() => {
    if (isAuthenticated) void refresh();
  }, POLL_INTERVAL_MS);

  useEffect(() => {
    if (!isAuthenticated) return;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeToAdminOrderEvents(() => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => void refresh(), 300);
    });
    return () => {
      unsubscribe();
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  }, [isAuthenticated, refresh]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const onVis = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [isAuthenticated, refresh]);

  useEffect(() => {
    primeOrderAlertSound();
  }, []);

  // Staff who can't manage orders never ring or pop up for customer replies (they carry the customer's email text).
  const returnAlerts = useMemo(
    () => (canSeeReplies ? allAlerts : allAlerts.filter((n) => n.type !== "CUSTOMER_REPLY")),
    [allAlerts, canSeeReplies],
  );
  const alertsRef = useRef(returnAlerts);
  alertsRef.current = returnAlerts;

  const acknowledgeReturns = useCallback(() => {
    const ids = alertsRef.current.map((n) => n.id);
    if (ids.length > 0) saveAcked([...loadAcked(), ...ids]);
    setReturnAlerts((prev) => prev.filter((n) => !ids.includes(n.id)));
  }, []);

  const value = useMemo(() => ({ returnAlerts, acknowledgeReturns }), [returnAlerts, acknowledgeReturns]);
  return <AdminReturnAlertsContext.Provider value={value}>{children}</AdminReturnAlertsContext.Provider>;
}

export function useAdminReturnAlerts(): AdminReturnAlertsContextValue {
  const ctx = useContext(AdminReturnAlertsContext);
  if (!ctx) throw new Error("useAdminReturnAlerts must be used inside <AdminReturnAlertsProvider>");
  return ctx;
}
