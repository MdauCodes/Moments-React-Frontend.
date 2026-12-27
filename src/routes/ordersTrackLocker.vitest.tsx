import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { LockerNote } from "@/components/orders/LockerNote";

const note = (statusV2: string) =>
  render(<LockerNote order={{ fulfillmentType: "CHUI_LOCKER", statusV2, chuiLockerName: "Sarit" } as never} />);

afterEach(() => cleanup());

describe("what a customer reads about a locker order", () => {
  it("says Chui sent the code once it is in the locker", () => {
    note("IN_LOCKER");
    screen.getByText("Sarit");
    screen.getByText("Your order is in the locker. Chui has sent you the code that opens it. Please collect it within 3 days.");
  });

  it.each(["COMING_BACK", "RETURNED", "PARCEL_PROBLEM"])("says we will call when %s", (s) => {
    note(s);
    screen.getByText("We will call you to agree the next step.");
  });
});
