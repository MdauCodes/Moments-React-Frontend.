import { redirectToStaffSignIn } from "@/components/StaffLinkGate";
import { isStaffAccount, isUseStaffLinkError } from "@/lib/staffLink";

/** Shop rule: a staff account that used a customer sign-in ends that session and goes to the staff sign-in. */
export async function sendStaffToStaffSignIn(logout: () => Promise<void>): Promise<void> {
  await logout().catch(() => undefined);
  redirectToStaffSignIn("/admin");
}

/** True (after sending them to the staff sign-in) when the error is the store's 403 USE_STAFF_LINK. */
export async function handleUseStaffLinkError(
  err: unknown,
  logout: () => Promise<void>,
): Promise<boolean> {
  const e = err as { status?: number; code?: string } | null;
  if (!isUseStaffLinkError(e?.status, e?.code)) return false;
  await sendStaffToStaffSignIn(logout);
  return true;
}

/** True (after sending them to the staff sign-in) when this signed-in user is a staff account. */
export async function handleStaffUser(
  user: Parameters<typeof isStaffAccount>[0] & object | null | undefined,
  logout: () => Promise<void>,
  alreadyStaff?: boolean,
): Promise<boolean> {
  const staff = alreadyStaff ?? (user ? isStaffAccount(user) : false);
  if (!staff) return false;
  await sendStaffToStaffSignIn(logout);
  return true;
}
