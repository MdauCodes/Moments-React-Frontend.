import { PERM } from "@/lib/permissions";
import { resolveStaffRole } from "@/lib/roles";

/** Customer reply alerts carry the customer's email text and address: managers only. */
export function canSeeCustomerReplies(
  user: Parameters<typeof resolveStaffRole>[0],
  hasPermission: (perm: string) => boolean,
): boolean {
  return resolveStaffRole(user) === "SUPER_ADMIN" || hasPermission(PERM.ORDER_MANAGE_ALL);
}
