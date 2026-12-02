import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Pencil, Store, Trash2 } from "lucide-react";
import ActionsMenu, { type ActionsMenuItem } from "./ActionsMenu.js";

const edit = vi.fn();
const sell = vi.fn();
const remove = vi.fn();
const ITEMS: ActionsMenuItem[] = [
  { key: "edit", label: "Uredi", icon: Pencil, onSelect: edit },
  { key: "sell", label: "Prodano u radnji", icon: Store, onSelect: sell },
  { key: "delete", label: "Obriši", icon: Trash2, onSelect: remove, danger: true },
];

// Two menus sharing one open id, as the page does.
function TwoMenus() {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div>
      {["A", "B"].map((id) => (
        <div key={id} className="relative">
          <ActionsMenu
            label={`Više akcija: ${id}`}
            menuLabel={`Akcije: ${id}`}
            items={ITEMS}
            open={openId === id}
            onOpenChange={(open) => setOpenId((current) => (open ? id : current === id ? null : current))}
          />
        </div>
      ))}
      <button type="button">Outside</button>
    </div>
  );
}

const trigger = (id = "A") => screen.getByRole("button", { name: `Više akcija: ${id}` });
const menu = (id = "A") => screen.queryByRole("menu", { name: `Akcije: ${id}` });

describe("ActionsMenu", () => {
  beforeEach(() => vi.clearAllMocks());

  it("opens on a click with the first item focused, and closes on a second click", async () => {
    render(<TwoMenus />);
    expect(trigger()).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(trigger());
    expect(menu()).toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(trigger()).toHaveAttribute("aria-controls", menu()!.id);
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Uredi", "Prodano u radnji", "Obriši"]);
    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Uredi" })).toHaveFocus();

    await userEvent.click(trigger());
    expect(menu()).not.toBeInTheDocument();
  });

  it("moves with the arrow keys, Home and End, and wraps around", async () => {
    render(<TwoMenus />);
    await userEvent.click(trigger());
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Prodano u radnji" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Uredi" })).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: "Obriši" })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("menuitem", { name: "Uredi" })).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("menuitem", { name: "Obriši" })).toHaveFocus();
  });

  it("opens from the keyboard: Enter on the first item, ArrowUp on the last", async () => {
    render(<TwoMenus />);
    trigger().focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("menuitem", { name: "Uredi" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: "Obriši" })).toHaveFocus();
  });

  it.each(["{Escape}", "{Tab}"])("closes on %s and gives focus back to the button", async (key) => {
    render(<TwoMenus />);
    await userEvent.click(trigger());
    await userEvent.keyboard(key);
    expect(menu()).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
  });

  it("closes on a click outside", async () => {
    render(<TwoMenus />);
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole("button", { name: "Outside" }));
    expect(menu()).not.toBeInTheDocument();
  });

  it("keeps only one menu open", async () => {
    render(<TwoMenus />);
    await userEvent.click(trigger("A"));
    await userEvent.click(trigger("B"));
    expect(menu("A")).not.toBeInTheDocument();
    expect(menu("B")).toBeInTheDocument();
    expect(screen.getAllByRole("menu")).toHaveLength(1);
  });

  it.each([
    ["Uredi", edit],
    ["Prodano u radnji", sell],
    ["Obriši", remove],
  ])("runs %s, closes and gives focus back to the button", async (label, handler) => {
    render(<TwoMenus />);
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole("menuitem", { name: label }));
    expect(handler).toHaveBeenCalledTimes(1);
    expect(menu()).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
  });

  it("runs the focused item with Enter", async () => {
    render(<TwoMenus />);
    await userEvent.click(trigger());
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(sell).toHaveBeenCalledTimes(1);
  });
});
