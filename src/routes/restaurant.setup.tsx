// The owner's first setup (doc 15 section 25.3): confirm the business details, add the preparer(s),
// optionally add nominated approvers, read how POs are approved, done. Nothing is locked after it:
// the owner can change people any time on the Team page.
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { Check } from "lucide-react";

import { PortalShell, usePortal } from "@/components/restaurant/PortalShell";
import {
  ErrorText,
  Field,
  Muted,
  Pill,
  PortalButton,
  PortalButtonLink,
  PortalCard,
  portalColors as c,
} from "@/components/restaurant/portalUi";
import { restaurantApi } from "@/services/restaurantApi";
import { isEmail, setupDoneSentence, splitTeam, type TeamPerson } from "@/lib/restaurantPortal";

type Stage = "details" | "preparers" | "approvers" | "how" | "done";

const STEPS: { stage: Stage; label: string }[] = [
  { stage: "details", label: "your business" },
  { stage: "preparers", label: "who prepares POs" },
  { stage: "approvers", label: "nominated approvers" },
  { stage: "how", label: "how POs are approved" },
];

export default function RestaurantSetupPage() {
  const [stage, setStage] = useState<Stage>("details");
  useEffect(() => {
    document.title = "Set up your restaurant · Moments Packaging";
  }, []);
  const index = STEPS.findIndex((s) => s.stage === stage);
  const setupStep =
    index >= 0 ? { step: index + 1, of: STEPS.length, label: STEPS[index].label } : null;
  return (
    <PortalShell page="setup" setupStep={setupStep}>
      <SetupBody stage={stage} setStage={setStage} />
    </PortalShell>
  );
}

interface PersonDraft {
  firstName: string;
  lastName: string;
  rank: string;
  email: string;
}

const blank: PersonDraft = { firstName: "", lastName: "", rank: "", email: "" };

const isBlank = (d: PersonDraft) => Object.values(d).every((v) => !v.trim());

function SetupBody({ stage, setStage }: { stage: Stage; setStage: (s: Stage) => void }) {
  const { restaurant, reload } = usePortal();
  const [draft, setDraft] = useState<PersonDraft>(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const team = splitTeam(restaurant.members, restaurant.invites);

  // Only the owner sets up, and only until it is finished.
  if (stage !== "done" && (restaurant.myRole !== "OWNER" || restaurant.setupFinished)) {
    return <Navigate to="/restaurant" replace />;
  }

  const set = (k: keyof PersonDraft) => (e: ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));

  /** Adds the form's person, if any. Returns false when it couldn't (the error is shown). */
  async function addDraft(role: "BUYER" | "APPROVER"): Promise<boolean> {
    if (isBlank(draft)) return true;
    if (!draft.firstName.trim() || !draft.lastName.trim() || !isEmail(draft.email)) {
      setError("Enter the person's first name, last name and email.");
      return false;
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
      setDraft(blank);
      await reload();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't add that person.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function next(role: "BUYER" | "APPROVER", to: Stage) {
    if (await addDraft(role)) {
      setError(null);
      setStage(to);
    }
  }

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      await restaurantApi.finishSetup();
      setStage("done");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't finish the setup.");
    } finally {
      setBusy(false);
    }
  }

  if (stage === "done") {
    return (
      <div className="mx-auto flex max-w-md flex-col items-start gap-3">
        <div
          aria-hidden="true"
          className="grid h-12 w-12 place-items-center rounded-full"
          style={{ background: c.green }}
        >
          <Check className="h-7 w-7 text-white" strokeWidth={3} />
        </div>
        <h1 className="text-[22px] font-bold">{restaurant.businessName} is ready to order</h1>
        <Muted>{setupDoneSentence(team.approvers, team.preparers)}</Muted>
        <div className="flex w-full flex-col gap-2 sm:flex-row">
          <PortalButtonLink to="/restaurant">Go to your home page</PortalButtonLink>
          <PortalButtonLink to="/restaurant/team" variant="secondary">
            Open the Team page
          </PortalButtonLink>
        </div>
        <Muted>Want to order on credit? You can apply now or at any time later.</Muted>
        <PortalButtonLink to="/restaurant/credit-application" variant="secondary">
          Apply for credit
        </PortalButtonLink>
      </div>
    );
  }

  if (stage === "details") {
    const owner = team.owners[0];
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <div>
          <h1 className="text-[22px] font-bold">Is this your business?</h1>
          <Muted className="mt-1.5">
            Moments opened this account for you. Check the details below.
          </Muted>
        </div>
        <PortalCard>
          <dl className="flex flex-col gap-2.5 text-[15px]">
            <Detail label="Business" value={restaurant.businessName} />
            {restaurant.restaurantCode && <Detail label="Code" value={restaurant.restaurantCode} />}
            {owner && <Detail label="Owner" value={owner.name} />}
            {owner && <Detail label="Owner's email" value={owner.email} />}
          </dl>
        </PortalCard>
        <Muted>
          If something is wrong, carry on and tell your contact at Moments; they can correct it.
        </Muted>
        <PortalButton onClick={() => setStage("preparers")} className="min-h-[52px] text-[16px]">
          Yes, this is right
        </PortalButton>
      </div>
    );
  }

  if (stage === "how") {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <h1 className="text-[22px] font-bold">How POs are approved</h1>
        <PortalCard>
          <ol className="flex list-decimal flex-col gap-3 pl-5 text-[15px] leading-relaxed">
            <li>
              A <strong>preparer</strong> makes the PO.
            </li>
            <li>
              You or a nominated approver approves it, in one of two ways:
              <ul className="mt-1.5 flex list-disc flex-col gap-1.5 pl-5">
                <li>
                  <strong>On paper:</strong> print the PO, sign it (<em>Prepared by</em> and{" "}
                  <em>Approved by</em>) and upload a clear scan or photo.
                </li>
                <li>
                  <strong>On screen:</strong> you or an approver presses <em>Approve</em>. After
                  that, Moments will call you to confirm.
                </li>
              </ul>
            </li>
            <li>Then it goes to Moments for payment, checks and delivery.</li>
          </ol>
        </PortalCard>
        <ErrorText>{error}</ErrorText>
        <PortalButton
          onClick={() => void finish()}
          disabled={busy}
          className="min-h-[52px] text-[16px]"
        >
          {busy ? "Finishing…" : "Got it, finish setup"}
        </PortalButton>
        <PortalButton variant="secondary" onClick={() => setStage("approvers")} disabled={busy}>
          Back
        </PortalButton>
      </div>
    );
  }

  const isPreparers = stage === "preparers";
  const role = isPreparers ? "BUYER" : "APPROVER";
  const people = isPreparers ? team.preparers : team.approvers;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-bold">
          {isPreparers ? "Who prepares your POs?" : "Nominated approvers (optional)"}
        </h1>
        <Muted className="mt-1.5">
          {isPreparers
            ? "A preparer makes the POs. It can be you, or one or more people on your team. Each one gets an email to confirm their place."
            : "A nominated approver can approve POs when you are not around. You are the default approver of every PO. Each one gets an email to confirm their place."}
        </Muted>
      </div>

      {people.length > 0 ? (
        <ul className="flex flex-col gap-2" aria-label={isPreparers ? "Preparers" : "Approvers"}>
          {people.map((p) => (
            <PersonRow key={p.key} person={p} />
          ))}
        </ul>
      ) : (
        <Muted>
          {isPreparers
            ? "Nobody added yet. If you will prepare the POs yourself, just carry on."
            : "Nobody added yet. You can skip this and add people later on the Team page."}
        </Muted>
      )}

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void addDraft(role);
        }}
        className="flex flex-col gap-2.5 rounded-[14px] border border-dashed p-3.5"
        style={{ borderColor: c.line }}
        noValidate
      >
        <div className="text-[14px] font-bold">
          {isPreparers ? "Add a preparer" : "Add a nominated approver"}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Field
            label="First name"
            autoComplete="off"
            value={draft.firstName}
            onChange={set("firstName")}
          />
          <Field
            label="Last name"
            autoComplete="off"
            value={draft.lastName}
            onChange={set("lastName")}
          />
        </div>
        <Field
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="off"
          value={draft.email}
          onChange={set("email")}
        />
        <Field label="Job or rank (optional)" value={draft.rank} onChange={set("rank")} />
        <PortalButton type="submit" variant="secondary" disabled={busy}>
          {busy ? "Adding…" : isPreparers ? "Add this preparer" : "Add this approver"}
        </PortalButton>
      </form>

      <ErrorText>{error}</ErrorText>

      {isPreparers ? (
        <>
          <PortalButton
            onClick={() => void next("BUYER", "approvers")}
            disabled={busy}
            className="min-h-[52px] text-[16px]"
          >
            {people.length === 0 && isBlank(draft) ? "I will prepare the POs myself" : "Continue"}
          </PortalButton>
          <PortalButton variant="secondary" onClick={() => setStage("details")} disabled={busy}>
            Back
          </PortalButton>
        </>
      ) : (
        <>
          <PortalButton
            onClick={() => void next("APPROVER", "how")}
            disabled={busy}
            className="min-h-[52px] text-[16px]"
          >
            {people.length === 0 && isBlank(draft) ? "Skip for now" : "Continue"}
          </PortalButton>
          <PortalButton variant="secondary" onClick={() => setStage("preparers")} disabled={busy}>
            Back
          </PortalButton>
        </>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-[12.5px]" style={{ color: c.muted }}>
        {label}
      </dt>
      <dd className="break-words font-semibold">{value}</dd>
    </div>
  );
}

function PersonRow({ person }: { person: TeamPerson }) {
  return (
    <li className="list-none">
      <PortalCard className="!p-3.5">
        <div className="flex items-start justify-between gap-2">
          <strong className="min-w-0 break-words">{person.name}</strong>
          <Pill tone={person.joined ? "good" : "wait"}>
            {person.joined ? "Confirmed" : "Email sent, not confirmed yet"}
          </Pill>
        </div>
        <div className="mt-0.5 break-words text-[13.5px]" style={{ color: c.muted }}>
          {[person.rank, person.email].filter(Boolean).join(" · ")}
        </div>
      </PortalCard>
    </li>
  );
}
