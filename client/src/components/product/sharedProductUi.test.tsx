import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { SearchX } from "lucide-react";
import Modal from "./Modal.js";
import EmptyState from "./EmptyState.js";

describe("Modal", () => {
  it("closes on Escape and on a backdrop click, but not on a click inside", async () => {
    const onClose = vi.fn();
    render(
      <Modal onClose={onClose}>
        <button type="button">Inside</button>
      </Modal>,
    );
    const dialog = screen.getByRole("dialog");

    await userEvent.click(screen.getByRole("button", { name: "Inside" }));
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent.click(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("stops listening for Escape after unmount", async () => {
    const onClose = vi.fn();
    const { unmount } = render(<Modal onClose={onClose}>x</Modal>);
    unmount();
    await userEvent.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("EmptyState", () => {
  it("shows the title, subtitle and an optional action link", () => {
    const { rerender } = render(
      <MemoryRouter>
        <EmptyState icon={SearchX} title="Nema" subtitle="Pokušajte ponovo" />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Nema" })).toBeInTheDocument();
    expect(screen.getByText("Pokušajte ponovo")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <EmptyState icon={SearchX} title="Nema" subtitle="x" action={{ to: "/browse-products", label: "Ponude" }} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Ponude" })).toHaveAttribute("href", "/browse-products");
  });
});
