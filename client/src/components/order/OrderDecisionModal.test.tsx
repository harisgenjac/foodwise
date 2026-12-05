import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import OrderDecisionModal from "./OrderDecisionModal.js";
import { apiMock, axiosError, makeOrder, makeOrderItem, t } from "../../test/utils.js";
import type { Order } from "../../types/index.js";

// Piletina 20 kg at 3.50 (70 KM) and Mlijeko 10 l at 1.40 (14 KM).
const ORDER = makeOrder({
  id: 8,
  code: "K7PM",
  items: [
    makeOrderItem({ id: 41, product_id: 1, product_name: "Piletina", quantity: "20", ordered_quantity: "20", unit_price: "3.50" }),
    makeOrderItem({ id: 42, product_id: 2, product_name: "Mlijeko", unit: "l", quantity: "10", ordered_quantity: "10", unit_price: "1.40" }),
  ],
});

const renderModal = (order: Order = ORDER) => {
  const onClose = vi.fn();
  const onDecided = vi.fn();
  render(<OrderDecisionModal order={order} restaurant="Restoran Ukus" onClose={onClose} onDecided={onDecided} />);
  return { onClose, onDecided };
};

const line = (product: string) =>
  screen.getAllByTestId("decision-line").find((element) => within(element).queryByText(product))!;
const choose = (product: string, action: "ACCEPT" | "ACCEPT_LESS" | "REJECT") =>
  userEvent.click(within(line(product)).getByRole("radio", { name: t(`orders.decision.actions.${action}`) }));
const reasonOf = (product: string) => within(line(product)).getByLabelText(t("orders.decision.reason"));
const button = (key: string) => screen.getByRole("button", { name: t(key) });

describe("OrderDecisionModal", () => {
  it("accepts every item after the summary", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order decision saved." } });
    const success = vi.spyOn(toast, "success");
    const { onClose, onDecided } = renderModal();

    expect(screen.getByRole("heading", { name: t("orders.decision.title", { code: "#K7PM" }) })).toBeInTheDocument();
    expect(screen.getByTestId("decision-total")).toHaveTextContent(t("orders.decision.total", { total: "84,00 KM" }));
    await userEvent.click(button("orders.decision.confirmDecision"));
    expect(screen.getByText(t("orders.decision.summaryAll", { count: 2, total: "84,00 KM" }))).toBeInTheDocument();
    await userEvent.click(button("orders.decision.save"));

    expect(apiMock.post).toHaveBeenCalledWith("/orders/8/decision", {
      items: [
        { item_id: 41, action: "ACCEPT" },
        { item_id: 42, action: "ACCEPT" },
      ],
    });
    expect(success).toHaveBeenCalledWith("Order decision saved.");
    expect(onClose).toHaveBeenCalled();
    expect(onDecided).toHaveBeenCalled();
  });

  it("accepts less with a shop sale and rejects an item with a note, showing the new total", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order decision saved." } });
    renderModal();

    await choose("Piletina", "ACCEPT_LESS");
    await userEvent.type(within(line("Piletina")).getByLabelText(t("orders.decision.acceptedQuantity", { product: "Piletina" })), "15");
    await userEvent.selectOptions(reasonOf("Piletina"), t("orders.reasonLabels.NOT_ENOUGH_STOCK"));
    await userEvent.click(within(line("Piletina")).getByRole("checkbox", { name: t("orders.decision.recordSale") }));
    // Prefilled with the difference.
    expect(within(line("Piletina")).getByLabelText(t("orders.decision.saleQuantity"))).toHaveValue("5");

    await choose("Mlijeko", "REJECT");
    await userEvent.selectOptions(reasonOf("Mlijeko"), t("orders.reasonLabels.OTHER"));
    await userEvent.type(within(line("Mlijeko")).getByLabelText(t("orders.decision.note")), "Ambalaža oštećena");

    expect(screen.getByTestId("decision-total")).toHaveTextContent(
      t("orders.decision.newTotal", { total: "52,50 KM", ordered: "84,00 KM" }),
    );
    await userEvent.click(button("orders.decision.confirmDecision"));
    expect(
      screen.getByText(t("orders.decision.summary", { accepted: 0, reduced: 1, rejected: 1, total: "52,50 KM" })),
    ).toBeInTheDocument();
    await userEvent.click(button("orders.decision.save"));

    expect(apiMock.post).toHaveBeenCalledWith("/orders/8/decision", {
      items: [
        { item_id: 41, action: "ACCEPT_LESS", quantity: 15, reason: "NOT_ENOUGH_STOCK", record_shop_sale: 5 },
        { item_id: 42, action: "REJECT", reason: "OTHER", note: "Ambalaža oštećena" },
      ],
    });
  });

  it("takes a decimal comma in Prihvati manje and counts the new total with it", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order decision saved." } });
    renderModal();

    await choose("Piletina", "ACCEPT_LESS");
    const field = within(line("Piletina")).getByLabelText(t("orders.decision.acceptedQuantity", { product: "Piletina" }));
    await userEvent.type(field, "12,5");
    expect(field).toHaveValue("12,5");
    // The short unit next to the field, not "kilogram (kg)".
    expect(field.parentElement).toHaveTextContent(/kg$/);
    expect(line("Piletina")).not.toHaveTextContent("kilogram");
    await userEvent.selectOptions(reasonOf("Piletina"), t("orders.reasonLabels.NOT_ENOUGH_STOCK"));
    // 12.5 kg × 3.50 + 14.00
    expect(screen.getByTestId("decision-total")).toHaveTextContent(
      t("orders.decision.newTotal", { total: "57,75 KM", ordered: "84,00 KM" }),
    );
    await userEvent.click(button("orders.decision.confirmDecision"));
    await userEvent.click(button("orders.decision.save"));
    expect(apiMock.post).toHaveBeenCalledWith("/orders/8/decision", {
      items: [
        { item_id: 41, action: "ACCEPT_LESS", quantity: 12.5, reason: "NOT_ENOUGH_STOCK" },
        { item_id: 42, action: "ACCEPT" },
      ],
    });
  });

  it("asks for a reason, a note for Other and a quantity below the ordered one", async () => {
    renderModal();
    await choose("Piletina", "ACCEPT_LESS");
    await userEvent.type(within(line("Piletina")).getByLabelText(t("orders.decision.acceptedQuantity", { product: "Piletina" })), "20");
    await choose("Mlijeko", "REJECT");
    await userEvent.click(button("orders.decision.confirmDecision"));

    expect(within(line("Piletina")).getByText(t("orders.decision.errors.quantity"))).toBeInTheDocument();
    expect(within(line("Mlijeko")).getByText(t("orders.decision.errors.reason"))).toBeInTheDocument();
    await userEvent.selectOptions(reasonOf("Mlijeko"), t("orders.reasonLabels.OTHER"));
    // The note is asked for on the next submit, not before the store could type it.
    expect(within(line("Mlijeko")).queryByText(t("orders.decision.errors.note"))).not.toBeInTheDocument();
    await userEvent.click(button("orders.decision.confirmDecision"));
    expect(within(line("Mlijeko")).getByText(t("orders.decision.errors.note"))).toBeInTheDocument();
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("rejects the whole order with a reason and the shop sales", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order decision saved." } });
    renderModal();

    await userEvent.click(button("orders.decision.rejectOrder"));
    expect(screen.getByRole("heading", { name: t("orders.decision.rejectTitle", { code: "#K7PM" }) })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(t("orders.decision.reason")), t("orders.reasonLabels.NOT_ENOUGH_STOCK"));
    await userEvent.click(screen.getByRole("checkbox", { name: t("orders.decision.recordSaleOf", { product: "Mlijeko" }) }));
    await userEvent.click(screen.getAllByRole("button", { name: t("orders.decision.rejectOrder") }).at(-1)!);
    expect(screen.getByText(t("orders.decision.summaryReject", { code: "#K7PM" }))).toBeInTheDocument();
    await userEvent.click(button("orders.decision.saveReject"));

    expect(apiMock.post).toHaveBeenCalledWith("/orders/8/decision", {
      reject_order: true,
      reason: "NOT_ENOUGH_STOCK",
      shop_sales: [{ product_id: 2, quantity: 10 }],
    });
  });

  it("asks for the note of Drugo only on a blur of the note or the next submit, not before typing", async () => {
    renderModal();
    await userEvent.click(button("orders.decision.rejectOrder"));
    const submit = () => userEvent.click(screen.getAllByRole("button", { name: t("orders.decision.rejectOrder") }).at(-1)!);
    await submit();
    expect(screen.getByText(t("orders.decision.errors.reason"))).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText(t("orders.decision.reason")), t("orders.reasonLabels.OTHER"));
    expect(screen.queryByText(t("orders.decision.errors.note"))).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(t("orders.decision.note")));
    await userEvent.tab();
    expect(screen.getByText(t("orders.decision.errors.note"))).toBeInTheDocument();

    // Chosen again: fresh until the next submit.
    await userEvent.selectOptions(screen.getByLabelText(t("orders.decision.reason")), t("orders.reasonLabels.QUALITY"));
    await userEvent.selectOptions(screen.getByLabelText(t("orders.decision.reason")), t("orders.reasonLabels.OTHER"));
    expect(screen.queryByText(t("orders.decision.errors.note"))).not.toBeInTheDocument();
    await submit();
    expect(screen.getByText(t("orders.decision.errors.note"))).toBeInTheDocument();
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("offers only accepting or rejecting the whole order when partial fulfilment is off", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order decision saved." } });
    renderModal({ ...ORDER, accept_partial: false });

    expect(screen.getByText(t("orders.decision.wholeOnly"))).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    await userEvent.click(button("orders.decision.acceptAll"));
    await userEvent.click(button("orders.decision.save"));
    expect(apiMock.post).toHaveBeenCalledWith("/orders/8/decision", {
      items: [
        { item_id: 41, action: "ACCEPT" },
        { item_id: 42, action: "ACCEPT" },
      ],
    });
  });

  it("opened from the Orders card offers Nazad and Prihvati, and Nazad closes it", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order decision saved." } });
    const onClose = vi.fn();
    render(
      <OrderDecisionModal order={{ ...ORDER, accept_partial: false }} restaurant="Restoran Ukus" onClose={onClose} onDecided={vi.fn()} fromCard />,
    );

    expect(screen.queryByRole("button", { name: t("orders.decision.rejectOrder") })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("orders.decision.acceptAll") })).not.toBeInTheDocument();
    await userEvent.click(button("orders.decision.back"));
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent.click(button("orders.decision.accept"));
    await userEvent.click(button("orders.decision.save"));
    expect(apiMock.post).toHaveBeenCalledWith("/orders/8/decision", {
      items: [
        { item_id: 41, action: "ACCEPT" },
        { item_id: 42, action: "ACCEPT" },
      ],
    });
  });

  it("opened on rejecting from the Orders card, Nazad closes it", async () => {
    const onClose = vi.fn();
    render(<OrderDecisionModal order={ORDER} restaurant="Restoran Ukus" onClose={onClose} onDecided={vi.fn()} initialStep="reject" fromCard />);

    await userEvent.click(button("orders.decision.back"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the dialog open and shows the server's error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = vi.spyOn(toast, "error");
    apiMock.post.mockRejectedValue(axiosError(400, "An expired product cannot be accepted."));
    const { onClose } = renderModal();

    await userEvent.click(button("orders.decision.confirmDecision"));
    await userEvent.click(button("orders.decision.save"));
    expect(error).toHaveBeenCalledWith("An expired product cannot be accepted.");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

// The store's till sold 4 kg of the 6 kg this order holds (products.shop_shortage).
describe("OrderDecisionModal after a sale in the shop", () => {
  const apples = (shortage: string, acceptPartial = true) =>
    makeOrder({
      id: 9,
      code: "J4BL",
      accept_partial: acceptPartial,
      items: [
        makeOrderItem({ id: 51, product_id: 3, product_name: "Jabuke", quantity: "6", ordered_quantity: "6", unit_price: "2.00", shop_shortage: shortage }),
      ],
    });

  it("starts on accepting what is left, with not enough in stock, and saves it", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order decision saved." } });
    renderModal(apples("4"));
    expect(within(line("Jabuke")).getByTestId("shortage-note")).toHaveTextContent(
      t("orders.decision.shortage", { amount: "2 kg" }),
    );
    expect(within(line("Jabuke")).getByRole("radio", { name: t("orders.decision.actions.ACCEPT_LESS") })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(within(line("Jabuke")).getByLabelText(t("orders.decision.acceptedQuantity", { product: "Jabuke" }))).toHaveValue("2");
    expect(reasonOf("Jabuke")).toHaveValue("NOT_ENOUGH_STOCK");

    await userEvent.click(button("orders.decision.confirmDecision"));
    await userEvent.click(button("orders.decision.save"));
    expect(apiMock.post).toHaveBeenCalledWith("/orders/9/decision", {
      items: [{ item_id: 51, action: "ACCEPT_LESS", quantity: 2, reason: "NOT_ENOUGH_STOCK" }],
    });
  });

  it("says with a toast that the store cannot accept everything", async () => {
    const errorToast = vi.spyOn(toast, "error");
    renderModal(apples("4"));
    await choose("Jabuke", "ACCEPT");
    await userEvent.click(button("orders.decision.confirmDecision"));
    expect(errorToast).toHaveBeenCalledWith(t("orders.decision.acceptAtMost", { product: "Jabuke", amount: "2 kg" }));
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("starts on rejecting an item the till sold entirely", () => {
    renderModal(apples("6"));
    expect(within(line("Jabuke")).getByTestId("shortage-note")).toHaveTextContent(t("orders.decision.shortageAll"));
    expect(within(line("Jabuke")).getByRole("radio", { name: t("orders.decision.actions.REJECT") })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("without partial fulfilment, says the order must be rejected", async () => {
    const errorToast = vi.spyOn(toast, "error");
    renderModal(apples("4", false));
    expect(screen.getByText(t("orders.decision.wholeOnlySold"))).toBeInTheDocument();
    await userEvent.click(button("orders.decision.acceptAll"));
    expect(errorToast).toHaveBeenCalledWith(t("orders.decision.mustRejectOrder", { product: "Jabuke", left: "2 kg" }));
    expect(screen.queryByText(t("orders.decision.irreversible"))).not.toBeInTheDocument();
    // Rejecting stays possible.
    await userEvent.click(button("orders.decision.rejectOrder"));
    expect(screen.getByRole("heading", { name: t("orders.decision.rejectTitle", { code: "#J4BL" }) })).toBeInTheDocument();
  });
});

describe("OrderDecisionModal for a delivery order", () => {
  const DELIVERY = { ...ORDER, fulfilment_method: "DELIVERY" as const };
  const renderDelivery = (preparationMinutes?: number) =>
    render(
      <OrderDecisionModal
        order={DELIVERY}
        restaurant="Restoran Ukus"
        onClose={vi.fn()}
        onDecided={vi.fn()}
        {...(preparationMinutes && { preparationMinutes })}
      />,
    );

  it("asks when the order will be ready, starting from the store's preparation time", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order decision saved." } });
    renderDelivery(45);
    await userEvent.click(button("orders.decision.confirmDecision"));
    const ready = screen.getByTestId("ready-time");
    expect(within(ready).getByRole("button", { name: t("orderSettings.minutes", { count: 45 }) })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await userEvent.click(within(ready).getByRole("button", { name: t("orderSettings.minutes", { count: 15 }) }));
    const before = Date.now();
    await userEvent.click(button("orders.decision.save"));

    const body = apiMock.post.mock.calls[0]![1] as { ready_at: string };
    const minutes = (new Date(body.ready_at).getTime() - before) / 60000;
    expect(minutes).toBeGreaterThan(14.9);
    expect(minutes).toBeLessThan(15.1);
  });

  it("needs an exact time later today", async () => {
    renderDelivery();
    await userEvent.click(button("orders.decision.confirmDecision"));
    await userEvent.click(within(screen.getByTestId("ready-time")).getByRole("button", { name: t("orders.decision.ready.exact") }));
    await userEvent.click(button("orders.decision.save"));
    expect(apiMock.post).not.toHaveBeenCalled();
    expect(screen.getByText(t("orders.decision.ready.invalid"))).toBeInTheDocument();
  });

  it("asks nothing when the whole order is rejected", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Order decision saved." } });
    renderDelivery();
    await userEvent.click(button("orders.decision.rejectOrder"));
    await userEvent.selectOptions(screen.getByLabelText(t("orders.decision.reason")), "QUALITY");
    await userEvent.click(screen.getAllByRole("button", { name: t("orders.decision.rejectOrder") }).at(-1)!);
    expect(screen.queryByTestId("ready-time")).not.toBeInTheDocument();
    await userEvent.click(button("orders.decision.saveReject"));
    expect(apiMock.post).toHaveBeenCalledWith("/orders/8/decision", expect.not.objectContaining({ ready_at: expect.anything() }));
  });
});
