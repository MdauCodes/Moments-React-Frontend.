import { useEffect } from "react";
import { BellRing } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAdminReturnAlerts } from "@/contexts/AdminReturnAlertsContext";
import { adminResources } from "@/services/adminResources";
import { startOrderAlertSound, stopOrderAlertSound } from "@/lib/orderAlertSound";

const isComplaint = (type: string) => type === "ORDER_COMPLAINT";

/** Same loud, undismissable alert as a new order, for a customer's return/refund/cancellation request. */
export function NewReturnAlertModal() {
  const { returnAlerts, acknowledgeReturns } = useAdminReturnAlerts();
  const navigate = useNavigate();
  const open = returnAlerts.length > 0;

  useEffect(() => {
    if (!open) return;
    startOrderAlertSound();
    return () => stopOrderAlertSound();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const original = document.title;
    const count = returnAlerts.length;
    let on = true;
    const t = setInterval(() => {
      document.title = on ? `(${count}) NEW RETURN!` : original;
      on = !on;
    }, 800);
    return () => {
      clearInterval(t);
      document.title = original;
    };
  }, [open, returnAlerts.length]);

  if (!open) return null;

  const complaints = returnAlerts.filter((n) => isComplaint(n.type)).length;
  const allComplaints = complaints === returnAlerts.length;
  const noComplaints = complaints === 0;
  const single = returnAlerts.length === 1;
  const title = allComplaints
    ? single ? "New complaint" : `${returnAlerts.length} new complaints`
    : noComplaints
      ? single ? "New return request" : `${returnAlerts.length} new return requests`
      : `${returnAlerts.length} customer requests need you`;

  const openRequests = () => {
    const ids = returnAlerts.map((n) => n.id);
    acknowledgeReturns();
    for (const id of ids) {
      adminResources.notifications.markRead(id).catch((err) => console.warn("markRead failed", err));
    }
    navigate(isComplaint(returnAlerts[0].type) ? "/admin/complaints" : "/admin/refund-requests");
  };

  return (
    <AlertDialog open>
      <AlertDialogContent
        className="border-2 border-red-500 sm:max-w-md"
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-red-500 text-white">
            <BellRing className="h-8 w-8" />
          </span>
          <AlertDialogTitle className="text-2xl font-bold text-red-600">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <ul className="w-full space-y-2 text-left text-sm">
              {returnAlerts.slice(0, 5).map((n) => (
                <li key={n.id} className="rounded-md border bg-muted/50 p-3">
                  <div className="text-xs font-medium uppercase text-red-600">
                    {isComplaint(n.type) ? "Complaint" : "Return request"}
                  </div>
                  <div className="font-semibold text-foreground">
                    {n.orderReference ? `${n.orderReference}: ` : ""}
                    {n.title}
                  </div>
                  <div className="text-muted-foreground">{n.message}</div>
                </li>
              ))}
              {returnAlerts.length > 5 && (
                <li className="text-center text-muted-foreground">+ {returnAlerts.length - 5} more</li>
              )}
            </ul>
          </AlertDialogDescription>
        </div>
        <AlertDialogFooter className="gap-2 sm:flex-col sm:space-x-0">
          <Button
            size="lg"
            className="w-full bg-red-600 text-white hover:bg-red-700"
            onClick={openRequests}
          >
            {allComplaints ? "Open complaints" : "Open return requests"}
          </Button>
          <Button size="lg" variant="outline" className="w-full" onClick={acknowledgeReturns}>
            Acknowledge
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
