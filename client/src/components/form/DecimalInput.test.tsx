import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DecimalInput from "./DecimalInput.js";

function Harness({ onValue }: { onValue: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <DecimalInput
      aria-label="Količina"
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

describe("DecimalInput", () => {
  it.each(["0,5", "0.5"])("keeps the decimal sign of %s: shows a comma, gives a point", async (typed) => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByRole("textbox", { name: "Količina" });
    await userEvent.type(input, typed);
    expect(input).toHaveValue("0,5");
    expect(onValue).toHaveBeenLastCalledWith("0.5");
  });

  it("does not take a second separator, a minus or letters", async () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByRole("textbox", { name: "Količina" });
    await userEvent.type(input, "-2,5,x");
    expect(input).toHaveValue("2,5");
    expect(onValue).toHaveBeenLastCalledWith("2.5");
  });
});
