import { claimableOf, pickableItems, type IssuePick, type PickableItem } from "@/lib/issueItems";

/** Tick the items a problem or return is about, and how many of each. Items with nothing left to
 *  claim are shown greyed out and cannot be ticked. Controlled: the parent holds the picks. */
export function IssueItemPicker({
  items,
  value,
  onChange,
  idPrefix = "issue-item",
}: {
  items: readonly PickableItem[];
  value: IssuePick[];
  onChange: (next: IssuePick[]) => void;
  idPrefix?: string;
}) {
  const lines = items.filter((it) => !!it.id);
  const open = pickableItems(items);

  function pickOf(id: string) {
    return value.find((p) => p.orderItemId === id);
  }
  function toggle(id: string, on: boolean) {
    onChange(on ? [...value.filter((p) => p.orderItemId !== id), { orderItemId: id, quantity: 1 }] : value.filter((p) => p.orderItemId !== id));
  }
  function setQty(id: string, max: number, qty: number) {
    const q = Math.min(max, Math.max(1, qty));
    onChange(value.map((p) => (p.orderItemId === id ? { ...p, quantity: q } : p)));
  }

  return (
    <fieldset className="grid gap-2" data-testid="issue-item-picker">
      <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Which items?</legend>
      {open.length === 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          Every item on this order already has a report or return request.
        </p>
      )}
      <ul className="space-y-2">
        {lines.map((it) => {
          const id = it.id as string;
          const max = claimableOf(it);
          const pick = pickOf(id);
          const disabled = max === 0;
          return (
            <li
              key={id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-sm ${disabled ? "opacity-50" : ""}`}
            >
              <label className="flex items-start gap-2" htmlFor={`${idPrefix}-${id}`}>
                <input
                  id={`${idPrefix}-${id}`}
                  type="checkbox"
                  className="mt-1"
                  checked={!!pick}
                  disabled={disabled}
                  onChange={(e) => toggle(id, e.target.checked)}
                />
                <span>
                  <span className="font-medium">{it.productName}</span>
                  {it.size ? <span className="text-muted-foreground">, {it.size}</span> : null}
                  <span className="block text-xs text-muted-foreground">
                    bought {it.quantity}
                    {disabled ? ", already reported" : max < it.quantity ? `, ${max} left to report` : ""}
                  </span>
                </span>
              </label>
              {pick && (
                <div className="flex items-center gap-1" aria-label={`Quantity for ${it.productName}`}>
                  <button
                    type="button"
                    aria-label={`Fewer ${it.productName}`}
                    disabled={pick.quantity <= 1}
                    onClick={() => setQty(id, max, pick.quantity - 1)}
                    className="h-7 w-7 rounded-full border border-border text-sm hover:bg-secondary disabled:opacity-40"
                  >
                    -
                  </button>
                  <span className="w-6 text-center text-sm" data-testid={`qty-${id}`}>{pick.quantity}</span>
                  <button
                    type="button"
                    aria-label={`More ${it.productName}`}
                    disabled={pick.quantity >= max}
                    onClick={() => setQty(id, max, pick.quantity + 1)}
                    className="h-7 w-7 rounded-full border border-border text-sm hover:bg-secondary disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
