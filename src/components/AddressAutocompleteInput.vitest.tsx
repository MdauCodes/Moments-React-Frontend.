import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AddressAutocompleteInput } from "./AddressAutocompleteInput";

const search = vi.hoisted(() => vi.fn());
vi.mock("@/services/tumaBodaMapsService", () => ({ fetchAddressSuggestions: search }));
afterEach(cleanup);

function Field({ select }: { select: () => void }) {
  const [value, set] = useState("");
  return <AddressAutocompleteInput value={value} onChange={set} onSelect={select} />;
}

it("explains no matches, clears the query and lets the shopper choose a landmark by keyboard", async () => {
  const select = vi.fn();
  const place = { description: "Yaya Centre", latitude: -1.29, longitude: 36.78, county: "Nairobi", placeId: null };
  search.mockResolvedValueOnce([]).mockResolvedValueOnce([place]);
  render(<Field select={select} />);
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "unknown" } });
  await screen.findByText(/No places found/, {}, { timeout: 4000 });
  fireEvent.click(screen.getByRole("button", { name: "Clear location" }));
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "Yaya" } });
  await screen.findByText("Yaya Centre", {}, { timeout: 4000 });
  fireEvent.keyDown(field, { key: "ArrowDown" });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(select).toHaveBeenCalledWith(place);
});
