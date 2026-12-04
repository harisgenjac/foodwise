import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DateInput from "./DateInput.js";
import { t } from "../../test/utils.js";

const renderInput = (value = "2026-03-05") => {
  const onChange = vi.fn();
  render(<DateInput label="Od" value={value} onChange={onChange} />);
  return { onChange, input: screen.getByLabelText("Od") };
};

describe("DateInput", () => {
  it("shows the date as dd.mm.yyyy.", () => {
    const { input } = renderInput();
    expect(input).toHaveValue("05.03.2026.");
    expect(input).toHaveAttribute("placeholder", t("common.dotDatePlaceholder"));
  });

  it("sends a typed date as YYYY-MM-DD when the field loses focus", async () => {
    const { input, onChange } = renderInput();
    await userEvent.clear(input);
    await userEvent.type(input, "1/12/2026");
    expect(onChange).not.toHaveBeenCalled();

    await userEvent.tab();
    expect(onChange).toHaveBeenCalledWith("2026-12-01");
  });

  it("adds the dots while digits are typed on a number pad", async () => {
    const { input, onChange } = renderInput();
    expect(input).toHaveAttribute("inputmode", "numeric");
    await userEvent.clear(input);
    await userEvent.type(input, "0511");
    expect(input).toHaveValue("05.11.");
    await userEvent.type(input, "2026");
    expect(input).toHaveValue("05.11.2026");

    await userEvent.tab();
    expect(onChange).toHaveBeenCalledWith("2026-11-05");
  });

  it("removes a dot with backspace instead of adding it back", async () => {
    const { input } = renderInput();
    await userEvent.clear(input);
    await userEvent.type(input, "05");
    expect(input).toHaveValue("05.");
    await userEvent.type(input, "{Backspace}");
    expect(input).toHaveValue("05");
  });

  it("has a calendar button 44 px wide over the field's full height", () => {
    const { input } = renderInput();
    expect(screen.getByRole("button", { name: t("common.pickDate") })).toHaveClass("inset-y-0", "right-0", "w-11");
    expect(input).toHaveClass("min-h-11", "pr-12", "text-base", "sm:text-sm");
  });

  it("sends a typed date on Enter", async () => {
    const { input, onChange } = renderInput();
    await userEvent.clear(input);
    await userEvent.type(input, "31.12.2026{Enter}");
    expect(onChange).toHaveBeenCalledWith("2026-12-31");
  });

  it("goes back to the current date after invalid text", async () => {
    const { input, onChange } = renderInput();
    await userEvent.clear(input);
    await userEvent.type(input, "31/02/2026");
    await userEvent.tab();

    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue("05.03.2026.");
  });

  it("marks a required field and shows its error", async () => {
    const onBlur = vi.fn();
    render(<DateInput label="Od" value="" onChange={vi.fn()} required error="Obavezno." onBlur={onBlur} />);
    const input = screen.getByLabelText("Od");
    expect(input).toHaveAttribute("aria-required", "true");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Obavezno.");

    await userEvent.click(input);
    await userEvent.tab();
    expect(onBlur).toHaveBeenCalled();
  });

  it("is neither required nor invalid by default", () => {
    const { input } = renderInput();
    expect(input).not.toHaveAttribute("aria-required");
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("sends the date picked in the calendar", async () => {
    const { onChange } = renderInput();
    await userEvent.click(screen.getByRole("button", { name: t("common.pickDate") }));
    fireEvent.change(screen.getByTestId("date-picker"), { target: { value: "2026-04-10" } });
    expect(onChange).toHaveBeenCalledWith("2026-04-10");
  });

  describe("card variant", () => {
    const renderCard = (value = "2026-12-04", disabled = false) => {
      const onChange = vi.fn();
      render(<DateInput label="Datum" value={value} onChange={onChange} variant="card" required disabled={disabled} />);
      return { onChange, input: screen.getByLabelText("Datum") };
    };

    it("shows the date as dd.mm.yyyy. with an orange asterisk", () => {
      const { input } = renderCard();
      expect(input).toHaveValue("04.12.2026.");
      expect(input).toHaveAttribute("placeholder", t("common.dotDatePlaceholder"));
      expect(screen.getByText("Datum")).toHaveClass("after:text-accent-700");
    });

    it("types with dots and sends YYYY-MM-DD, also with the closing dot", async () => {
      const { input, onChange } = renderCard("");
      await userEvent.type(input, "31122026");
      expect(input).toHaveValue("31.12.2026");
      await userEvent.tab();
      expect(onChange).toHaveBeenCalledWith("2026-12-31");

      onChange.mockClear();
      await userEvent.clear(input);
      await userEvent.type(input, "1.1.2027.");
      await userEvent.tab();
      expect(onChange).toHaveBeenCalledWith("2027-01-01");
    });

    it("locks the field without the calendar button", () => {
      const { input } = renderCard("2026-12-04", true);
      expect(input).toBeDisabled();
      expect(screen.queryByRole("button", { name: t("common.pickDate") })).not.toBeInTheDocument();
    });
  });
});
