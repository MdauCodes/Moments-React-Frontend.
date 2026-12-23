import { ReactNode, useEffect, useState } from "react";
import { ChristmasBar } from "@/components/christmas/ChristmasBar";
import { HolidayNotice } from "@/components/HolidayNotice";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { WhatsAppFloat } from "./WhatsAppFloat";
import { SignUpFab } from "./SignUpFab";
import { EnquireFab } from "./EnquireFab";
import { useRevealAfterActiveMs } from "@/hooks/useEngagementClock";
import { SIGNUP_FAB_REVEAL_MS } from "@/lib/engagementSignals";
import { PageProgressBar } from "./PageProgressBar";
import { AppSplash } from "./AppSplash";
import { BottomNav } from "./BottomNav";
import { CookieConsent } from "./CookieConsent";
import { AddToHomeScreenPrompt } from "./AddToHomeScreenPrompt";
import { CelebratoryRewardBanner } from "./CelebratoryRewardBanner";
import { CartAddedSheet } from "./CartAddedSheet";

// The welcome starter offer and the insider email prompt used to be mounted here (and again in
// the homepage's own copy of this layout). Both now live behind the single engagement gate
// mounted once in App.tsx — see components/engagement/EngagementPrompts.tsx.

const SPLASH_KEY = "moments_splash_shown";

function FirstVisitSplash() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(SPLASH_KEY)) return;
    sessionStorage.setItem(SPLASH_KEY, "1");
    setShow(true);
  }, []);

  if (!show) return null;
  return <AppSplash />;
}

function LayoutShell({ children }: { children: ReactNode }) {
  // The Enquire button is back (owner, 22 Dec 2026). It opens the Contact page form, not the old
  // slide-up panel. It stacks above SignUpFab once that has appeared, else takes its place.
  const signUpFabPresent = useRevealAfterActiveMs(SIGNUP_FAB_REVEAL_MS);
  return (
    <>
      <FirstVisitSplash />
      <PageProgressBar />
      <div className="flex min-h-screen flex-col bg-background">
        <AddToHomeScreenPrompt />
        <CelebratoryRewardBanner />
        <SiteHeader />
        <HolidayNotice />
        <ChristmasBar />
        <main className="flex-1 pb-16 md:pb-0">{children}</main>
        <SiteFooter />
        <WhatsAppFloat />
        <SignUpFab />
        <EnquireFab withSignUpFab={signUpFabPresent} />
        <CookieConsent />
        <BottomNav />
      </div>
      <CartAddedSheet />
    </>
  );
}

export function SiteLayout({ children }: { children: ReactNode }) {
  return <LayoutShell>{children}</LayoutShell>;
}
