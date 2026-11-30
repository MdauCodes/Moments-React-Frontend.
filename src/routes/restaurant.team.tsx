// Team page (doc 15 sections 25.3 and 25.10 Q2). Three roles: the owner, nominated approvers and
// preparers. The owner adds and removes approvers and preparers directly, at once, with nothing to
// ask Moments. A preparer can propose an approver; the owner approves or declines the proposal.
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import { PortalShell, usePortal } from "@/components/restaurant/PortalShell";
import {
  ErrorText,
  Field,
  Muted,
  Pill,
  PortalButton,
  PortalCard,
  portalColors as c,
} from "@/components/restaurant/portalUi";
import { restaurantApi, type NominationRow } from "@/services/restaurantApi";
import {
  dateTime,
  isEmail,
  roleLabel,
  splitTeam,
  type RestaurantRole,
  type TeamPerson,
} from "@/lib/restaurantPortal";

export default function RestaurantTeamPage() {
  useEffect(() => {
    document.title = "Team · Moments Packaging";
  }, []);
  return (
    <PortalShell page="team">
      <TeamBody />
    </PortalShell>
  );
}

interface Draft {
  firstName: string;
  lastName: string;
  email: string;
  rank: string;
  note: string;
}

const blank: Draft = { firstName: "", lastName: "", email: "", rank: "", note: "" };

function TeamBody() {
  const { restaurant, reload } = usePortal();
  const isOwner = restaurant.myRole === "OWNER";
  const isPreparer = restaurant.myRole === "BUYER";
  const team = splitTeam(restaurant.members, restaurant.invites);

  const [nominations, setNominations] = useState<NominationRow[] | null>(null);
  const [nominationsError, setNominationsError] = useState<string | null>(null);

  const loadNominations = useCallback(async () => {
    try {
      setNominations(await restaurantApi.nominations());
      setNominationsError(null);
    } catch (e) {
      setNominationsError(e instanceof Error ? e.message : "Couldn't load the proposals.");
    }
  }, []);

  useEffect(() => {
    if (isOwner || isPreparer) void loadNominations();
  }, [isOwner, isPreparer, loadNominations]);

  const waiting = (nominations ?? []).filter((n) => n.status === "PENDING");
  const decided = (nominations ?? []).filter((n) => n.status !== "PENDING");

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold">Team</h1>
        <Muted>
          Everyone at {restaurant.businessName} who can sign in. Each person signs in with their
          email and a code; nobody has a password.
        </Muted>
      </div>

      <PortalCard aria-labelledby="h-owner">
        <h2 id="h-owner" className="text-[18px] font-bold">
          Owner
        </h2>
        <Muted>
          The owner approves every PO by default, and approves proposals for new nominated
          approvers.
        </Muted>
        <PeopleList people={team.owners} empty="No owner is listed yet." />
      </PortalCard>

      {isOwner && waiting.length > 0 && (
        <PortalCard aria-labelledby="h-wait">
          <h2 id="h-wait" className="text-[18px] font-bold">
            Waiting for your decision · {waiting.length}
          </h2>
          <ul className="mt-2 flex flex-col gap-2">
            {waiting.map((n) => (
              <Proposal
                key={n.id}
                row={n}
                onDone={() => void Promise.all([loadNominations(), reload()])}
              />
            ))}
          </ul>
        </PortalCard>
      )}

      <Section
        id="approvers"
        title="Nominated approvers"
        help="They approve POs when the owner is not around."
        people={team.approvers}
        empty="No nominated approvers. The owner approves every PO."
        role="APPROVER"
        canEdit={isOwner}
        onChanged={reload}
        addLabel="Add a nominated approver"
      />

      {isPreparer && (
        <ProposeApprover onSent={loadNominations} rows={nominations} error={nominationsError} />
      )}

      <Section
        id="preparers"
        title="Preparers"
        help="They make the POs. A PO shows who prepared it and when."
        people={team.preparers}
        empty="No preparers yet. Add the people who make your POs."
        role="BUYER"
        canEdit={isOwner}
        onChanged={reload}
        addLabel="Add a preparer"
      />

      {isOwner && (nominationsError || decided.length > 0) && (
        <PortalCard aria-labelledby="h-past">
          <h2 id="h-past" className="text-[18px] font-bold">
            Past proposals
          </h2>
          {nominationsError && <ErrorText>{nominationsError}</ErrorText>}
          <ul className="mt-2 flex flex-col gap-2">
            {decided.map((n) => (
              <NominationLine key={n.id} row={n} />
            ))}
          </ul>
        </PortalCard>
      )}
    </div>
  );
}

function Section({
  id,
  title,
  help,
  people,
  empty,
  role,
  canEdit,
  onChanged,
  addLabel,
}: {
  id: string;
  title: string;
  help: string;
  people: TeamPerson[];
  empty: string;
  role: "APPROVER" | "BUYER";
  canEdit: boolean;
  onChanged: () => Promise<unknown>;
  addLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(blank);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const set = (k: keyof Draft) => (e: ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!draft.firstName.trim() || !draft.lastName.trim() || !isEmail(draft.email)) {
      return setError("Enter the person's first name, last name and email.");
    }
    setBusy(true);
    setError(null);
    try {
      await restaurantApi.addMember({
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        email: draft.email.trim(),
        rank: draft.rank.trim() || undefined,
        role,
      });
      setDone(`${draft.firstName.trim()} has been emailed to confirm their place.`);
      setDraft(blank);
      setOpen(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that person.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PortalCard aria-labelledby={`h-${id}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id={`h-${id}`} className="text-[18px] font-bold">
            {title}
          </h2>
          <Muted>{help}</Muted>
        </div>
        {canEdit && !open && (
          <PortalButton
            variant="secondary"
            className="shrink-0"
            onClick={() => {
              setDone(null);
              setOpen(true);
            }}
          >
            {addLabel}
          </PortalButton>
        )}
      </div>
      {open && (
        <form
          onSubmit={(e) => void add(e)}
          className="mt-3 flex flex-col gap-2.5 rounded-[12px] border p-3.5"
          style={{ borderColor: c.line, background: c.page }}
          noValidate
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="First name" value={draft.firstName} onChange={set("firstName")} />
            <Field label="Last name" value={draft.lastName} onChange={set("lastName")} />
          </div>
          <Field
            label="Email"
            type="email"
            inputMode="email"
            value={draft.email}
            onChange={set("email")}
          />
          <Field label="Job or rank (optional)" value={draft.rank} onChange={set("rank")} />
          <ErrorText>{error}</ErrorText>
          <div className="flex flex-col gap-2 sm:flex-row">
            <PortalButton type="submit" disabled={busy}>
              {busy ? "Adding…" : "Add and send the email"}
            </PortalButton>
            <PortalButton variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </PortalButton>
          </div>
        </form>
      )}
      {done && (
        <p role="status" className="mt-3 text-[14px] font-semibold" style={{ color: c.green }}>
          {done}
        </p>
      )}
      <PeopleList people={people} empty={empty} onChanged={canEdit ? onChanged : undefined} />
    </PortalCard>
  );
}

function PeopleList({
  people,
  empty,
  onChanged,
}: {
  people: TeamPerson[];
  empty: string;
  onChanged?: () => Promise<unknown>;
}) {
  if (people.length === 0) return <Muted className="mt-3">{empty}</Muted>;
  return (
    <ul className="mt-3 flex flex-col divide-y">
      {people.map((p) => (
        <PersonLine key={p.key} person={p} onChanged={onChanged} />
      ))}
    </ul>
  );
}

function PersonLine({
  person,
  onChanged,
}: {
  person: TeamPerson;
  onChanged?: () => Promise<unknown>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canRemove = !!onChanged && person.role !== "OWNER" && (person.memberId || person.inviteId);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      if (person.memberId) await restaurantApi.setMemberActive(person.memberId, false);
      else if (person.inviteId) await restaurantApi.cancelInvite(person.inviteId);
      setConfirming(false);
      await onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't remove that person.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex list-none flex-col gap-2 py-3" style={{ borderColor: c.line }}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="break-words font-semibold">
            {person.name}
            {person.rank && (
              <span className="font-normal" style={{ color: c.muted }}>
                {" "}
                · {person.rank}
              </span>
            )}
          </div>
          <div className="break-words text-[13.5px]" style={{ color: c.muted }}>
            {[person.email, person.phone].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Pill tone={person.joined ? "info" : "wait"}>
            {person.joined ? roleLabel(person.role as RestaurantRole) : "Not confirmed yet"}
          </Pill>
          {canRemove && !confirming && (
            <button
              type="button"
              className="min-h-11 px-2 text-[14px] font-semibold underline"
              style={{ color: c.danger }}
              onClick={() => setConfirming(true)}
            >
              {person.joined ? "Remove" : "Withdraw"}
            </button>
          )}
        </div>
      </div>
      {confirming && (
        <div
          role="alertdialog"
          aria-label={`Remove ${person.name}`}
          className="flex flex-col gap-2 rounded-[10px] p-3 text-[14px]"
          style={{ background: c.soft }}
        >
          <span>
            {person.joined
              ? `Remove ${person.name}? They can no longer sign in to this restaurant. This takes effect now.`
              : `Withdraw the email to ${person.name}?`}
          </span>
          <div className="flex gap-2">
            <PortalButton onClick={() => void remove()} disabled={busy}>
              {busy ? "Working…" : person.joined ? "Yes, remove" : "Yes, withdraw"}
            </PortalButton>
            <PortalButton variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
              Keep
            </PortalButton>
          </div>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </li>
  );
}

function NominationLine({ row }: { row: NominationRow }) {
  const tone = row.status === "APPROVED" ? "good" : row.status === "DECLINED" ? "bad" : "wait";
  const label =
    row.status === "APPROVED"
      ? "Approved"
      : row.status === "DECLINED"
        ? "Declined"
        : "Waiting for the owner";
  return (
    <li className="list-none rounded-[10px] border p-3 text-[14px]" style={{ borderColor: c.line }}>
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 break-words font-semibold">{row.fullName}</span>
        <Pill tone={tone}>{label}</Pill>
      </div>
      <div className="mt-1 text-[12.5px]" style={{ color: c.muted }}>
        {[row.rank, row.email].filter(Boolean).join(" · ")}
      </div>
      <div className="mt-1 text-[12.5px]" style={{ color: c.muted }}>
        Proposed {dateTime(row.createdAt)}
        {row.proposedBy ? ` by ${row.proposedBy}` : ""}
        {row.decidedAt ? ` · decided ${dateTime(row.decidedAt)}` : ""}
      </div>
      {row.note && (
        <div className="mt-1 text-[13px]" style={{ color: c.muted }}>
          Note: {row.note}
        </div>
      )}
    </li>
  );
}

/** One proposal waiting for the owner, with Approve and Decline. */
function Proposal({ row, onDone }: { row: NominationRow; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    try {
      await restaurantApi.decideNomination(row.id, approve);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save your decision.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="list-none rounded-[10px] border p-3" style={{ borderColor: c.line }}>
      <div className="font-semibold">{row.fullName}</div>
      <div className="text-[13.5px]" style={{ color: c.muted }}>
        {[row.rank, row.email].filter(Boolean).join(" · ")}
      </div>
      <div className="mt-1 text-[13px]" style={{ color: c.muted }}>
        Proposed {row.proposedBy ? `by ${row.proposedBy} ` : ""}
        {dateTime(row.createdAt)} as a nominated approver.
        {row.note ? ` "${row.note}"` : ""}
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="mt-2 flex gap-2">
        <PortalButton onClick={() => void decide(true)} disabled={busy}>
          Approve
        </PortalButton>
        <PortalButton variant="secondary" onClick={() => void decide(false)} disabled={busy}>
          Decline
        </PortalButton>
      </div>
    </li>
  );
}

/** A preparer proposes a nominated approver; the owner decides. */
function ProposeApprover({
  onSent,
  rows,
  error,
}: {
  onSent: () => Promise<void>;
  rows: NominationRow[] | null;
  error: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(blank);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const set = (k: keyof Draft) => (e: ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!draft.firstName.trim() || !draft.lastName.trim() || !isEmail(draft.email)) {
      return setFormError("Enter the person's first name, last name and email.");
    }
    setBusy(true);
    setFormError(null);
    try {
      await restaurantApi.propose({
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        email: draft.email.trim(),
        rank: draft.rank.trim() || undefined,
        note: draft.note.trim() || undefined,
      });
      setDone("Sent. The owner will approve or decline it.");
      setDraft(blank);
      setOpen(false);
      await onSent();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't send the proposal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PortalCard aria-labelledby="h-propose">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="h-propose" className="text-[18px] font-bold">
            Propose an approver
          </h2>
          <Muted>
            Suggest someone to approve POs. The owner decides; if they approve, the person gets an
            email to confirm.
          </Muted>
        </div>
        {!open && (
          <PortalButton
            variant="secondary"
            className="shrink-0"
            onClick={() => {
              setDone(null);
              setOpen(true);
            }}
          >
            Propose an approver
          </PortalButton>
        )}
      </div>
      {open && (
        <form
          onSubmit={(e) => void send(e)}
          className="mt-3 flex flex-col gap-2.5 rounded-[12px] border p-3.5"
          style={{ borderColor: c.line, background: c.page }}
          noValidate
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="First name" value={draft.firstName} onChange={set("firstName")} />
            <Field label="Last name" value={draft.lastName} onChange={set("lastName")} />
          </div>
          <Field
            label="Email"
            type="email"
            inputMode="email"
            value={draft.email}
            onChange={set("email")}
          />
          <Field label="Job or rank (optional)" value={draft.rank} onChange={set("rank")} />
          <Field
            label="Why this person (optional)"
            value={draft.note}
            onChange={set("note")}
            maxLength={300}
          />
          <ErrorText>{formError}</ErrorText>
          <div className="flex flex-col gap-2 sm:flex-row">
            <PortalButton type="submit" disabled={busy}>
              {busy ? "Sending…" : "Send to the owner"}
            </PortalButton>
            <PortalButton variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </PortalButton>
          </div>
        </form>
      )}
      {done && (
        <p role="status" className="mt-3 text-[14px] font-semibold" style={{ color: c.green }}>
          {done}
        </p>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      {rows === null && !error && <Muted className="mt-3">Loading your proposals…</Muted>}
      {rows && rows.length === 0 && (
        <Muted className="mt-3">You haven't proposed anyone yet.</Muted>
      )}
      {rows && rows.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {rows.map((n) => (
            <NominationLine key={n.id} row={n} />
          ))}
        </ul>
      )}
    </PortalCard>
  );
}
