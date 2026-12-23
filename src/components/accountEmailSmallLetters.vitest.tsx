import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/contexts/AuthContext";
import { AuthModalProvider, useAuthModal } from "@/contexts/AuthModalContext";
import { AuthModal } from "@/components/AuthModal";
import { RegistrationDetailsWizard } from "@/components/RegistrationDetailsWizard";
import LoginPage from "@/routes/account.login";
import ForgotPage from "@/routes/account.forgot-password";

// The page frame needs the cart and the shop's settings; only the forms matter here.
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: ReactNode }) => <>{children}</> }));

function OpenPopup() {
  const { openLogin } = useAuthModal();
  return <button onClick={() => openLogin()}>open sign in</button>;
}

/** Owner, 22 Dec 2026: the account forms never hold a capital letter in the email, typed or pasted. */
describe("account emails are in small letters", () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { status: 401 })));
  afterEach(cleanup);

  const forms = {
    register: <RegistrationDetailsWizard accountType="BUSINESS" onSuccess={() => undefined} />,
    "sign in": <LoginPage />,
    "forgot password": <ForgotPage />,
    "sign in pop-up": <><OpenPopup /><AuthModal /></>,
  };

  for (const [name, form] of Object.entries(forms)) {
    it(name, async () => {
      render(<MemoryRouter><AuthProvider><AuthModalProvider>{form}</AuthModalProvider></AuthProvider></MemoryRouter>);
      if (name === "sign in pop-up") fireEvent.click(screen.getByText("open sign in"));
      const box = document.querySelector<HTMLInputElement>('input[type="email"]')!;
      fireEvent.change(box, { target: { value: "Jane.W@Gmail.COM" } });
      expect(box.value).toBe("jane.w@gmail.com");
      expect(screen.queryByDisplayValue("Jane.W@Gmail.COM")).toBeNull();
    });
  }
});
