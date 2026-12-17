import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { NewOrderAlertModal } from "@/components/admin/NewOrderAlertModal";
import { NewReturnAlertModal } from "@/components/admin/NewReturnAlertModal";
import { RisellerRecordReminder } from "@/components/admin/RisellerRecordReminder";
import { RisellerBacklogModal } from "@/components/admin/RisellerBacklogModal";
import { Forbidden } from "@/components/admin/Forbidden";
import { redirectToStaffSignIn } from "@/components/StaffLinkGate";
import { StaffBounceStop } from "@/components/StaffBounceStop";
import { clearStaffBounces } from "@/lib/staffBounce";
import { useAuth } from "@/contexts/AdminAuthContext";
import { AdminOrdersProvider } from "@/contexts/AdminOrdersContext";
import { AdminReturnAlertsProvider } from "@/contexts/AdminReturnAlertsContext";
import type { BackendRole } from "@/services/adminApi";

export interface ProtectedRouteProps {
  requiredRole?: BackendRole;
}

export function ProtectedRoute({ requiredRole }: ProtectedRouteProps) {
  const { user, isAuthenticated, isCheckingSession, ensureValidSession, mustChangePassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const hasRequiredRole = !requiredRole || !!user?.roles.includes(requiredRole);
  // Test hosts: the bounce guard stopped the trip to the staff sign-in (it keeps coming back).
  const [bounceStopped, setBounceStopped] = useState(false);

  const redirectToLogin = () => {
    const onLoginPage =
      location.pathname === "/login" ||
      location.pathname.startsWith("/admin/login");
    if (onLoginPage) return;
    // Signed out (with or without the staff-link marker): straight to the staff sign-in, carrying the page they wanted.
    if (!redirectToStaffSignIn(`${location.pathname}${location.search}`)) setBounceStopped(true);
  };

  useEffect(() => {
    if (isCheckingSession) return;

    if (!isAuthenticated) {
      redirectToLogin();
      return;
    }

    // Force password change before allowing any other admin navigation.
    if (mustChangePassword && location.pathname !== "/admin/change-password") {
      navigate("/admin/change-password", { replace: true });
      return;
    }

    void ensureValidSession().then((session) => {
      if (!session) redirectToLogin();
      else clearStaffBounces(); // signed in and on a page: the sign-in worked
    });
  }, [ensureValidSession, isAuthenticated, isCheckingSession, location.pathname, mustChangePassword, navigate, user?.refreshToken]);

  if (bounceStopped) return <StaffBounceStop onRetry={() => { setBounceStopped(false); redirectToLogin(); }} />;
  if (isCheckingSession || !isAuthenticated) return null;
  if (mustChangePassword && location.pathname !== "/admin/change-password") return null;
  if (!hasRequiredRole) return <Forbidden resource="this admin area" />;
  return (
    <AdminOrdersProvider>
      <AdminReturnAlertsProvider>
        <Outlet />
        <NewOrderAlertModal />
        <NewReturnAlertModal />
        <RisellerRecordReminder />
        <RisellerBacklogModal />
      </AdminReturnAlertsProvider>
    </AdminOrdersProvider>
  );
}

export const AdminProtectedRoute = ProtectedRoute;
export default ProtectedRoute;
