import { screen } from "@testing-library/react";
import SubscribeModal from "./SubscribeModal.js";
import { makeUser, renderWithProviders } from "../../test/utils.js";

const PLAN = { id: 1, name: "Standard", credits_per_period: 50, price: "20.00" };

describe("SubscribeModal", () => {
  it("names the month in the genitive for a plan change from next month", async () => {
    renderWithProviders(
      <SubscribeModal plan={PLAN} period="next" month="2027-01-01" monthStarted onClose={() => {}} />,
      { user: makeUser({ role: "STORE" }) },
    );
    expect(await screen.findByText(/Novi plan važi od januara 2027;/)).toBeInTheDocument();
  });

  it("keeps the plain month name for this month", async () => {
    renderWithProviders(
      <SubscribeModal plan={PLAN} period="current" month="2027-01-01" monthStarted={false} onClose={() => {}} />,
      { user: makeUser({ role: "STORE" }) },
    );
    expect(await screen.findByText("Pretplata važi za januar 2027.")).toBeInTheDocument();
  });
});
