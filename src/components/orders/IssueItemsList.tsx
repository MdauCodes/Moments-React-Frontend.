import { OUTCOME_LABEL, type IssueItemView } from "@/lib/issueItems";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(n);

/** The items a customer picked on a complaint or return request, with how each was settled once
 *  our team has dealt with it. Renders nothing for requests that have no items. */
export function IssueItemsList({ items }: { items?: IssueItemView[] | null }) {
  if (!items || items.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1" aria-label="Items in this report" data-testid="issue-items-list">
      {items.map((it) => (
        <li key={it.orderItemId} className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>
            {it.name}
            {it.size ? `, ${it.size}` : ""} x {it.quantity}
          </span>
          {it.outcome && (
            <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold">
              {OUTCOME_LABEL[it.outcome] ?? it.outcome}
              {it.outcome === "STORE_CREDIT" && it.creditAmount != null ? `: ${fmt(it.creditAmount)}` : ""}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
