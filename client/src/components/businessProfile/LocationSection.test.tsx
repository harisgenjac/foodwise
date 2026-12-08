import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LocationSection from "./LocationSection.js";
import type { LocationMapProps } from "../profile/LocationMap.js";
import { t } from "../../test/utils.js";

// Leaflet does not run in jsdom: the map is a stand-in that moves the pin like a click on the real map.
vi.mock("../profile/LocationMap.js", () => ({
  default: ({ onChange, label }: LocationMapProps) => (
    <div aria-label={label} data-testid="map">
      <button type="button" onClick={() => onChange({ latitude: 44.2, longitude: 17.9 })}>
        map click
      </button>
    </div>
  ),
}));

describe("LocationSection", () => {
  it("asks before moving the pin in a dialog rendered over the page, not inside the map's card", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <LocationSection
        value={{ latitude: 43.85, longitude: 18.41 }}
        onChange={onChange}
        cityCenter={null}
        addressLine="Ferhadija 1, Sarajevo"
      />,
    );
    await userEvent.click(await screen.findByRole("button", { name: "map click" }));

    const dialog = screen.getByRole("dialog", { name: t("profile.location.changeTitle") });
    // A portal into document.body: no stacking context of the card or the map can cover it.
    expect(container.contains(dialog)).toBe(false);
    expect(screen.getByTestId("modal-backdrop").parentElement).toBe(document.body);
    expect(container.contains(screen.getByTestId("map"))).toBe(true);
    expect(dialog).toHaveTextContent(t("profile.location.changeText"));
    expect(screen.getByRole("button", { name: t("common.cancel") })).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: t("profile.location.changeConfirm") }));
    expect(onChange).toHaveBeenCalledWith({ latitude: 44.2, longitude: 17.9 });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
