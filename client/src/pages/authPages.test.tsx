import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LoginPage from "./LoginPage.js";
import RegisterPage from "./RegisterPage.js";
import { apiMock, axiosError, makeUser, renderWithProviders, t } from "../test/utils.js";

describe("LoginPage", () => {
  const renderLogin = () => renderWithProviders(<LoginPage />, { route: "/login", path: "/login" });

  const submit = async (email: string, password: string) => {
    await userEvent.type(screen.getByLabelText(t("auth.email")), email);
    await userEvent.type(screen.getByLabelText(t("auth.password")), password);
    await userEvent.click(screen.getByRole("button", { name: t("auth.loginButton") }));
  };

  it("asks for both fields before logging in", async () => {
    renderLogin();
    const email = screen.getByLabelText(t("auth.email"));
    expect(email).toHaveAttribute("aria-required", "true");
    expect(email).not.toHaveAttribute("aria-invalid");

    await userEvent.click(screen.getByRole("button", { name: t("auth.loginButton") }));
    expect(apiMock.post).not.toHaveBeenCalled();
    expect(email).toHaveAccessibleDescription(t("common.fieldRequired"));
    expect(screen.getByLabelText(t("auth.password"))).toHaveAccessibleDescription(t("common.fieldRequired"));
    expect(email).toHaveFocus();
    expect(screen.queryByText(t("auth.loginError"))).not.toBeInTheDocument();
  });

  it("shows the footer under the form", () => {
    renderLogin();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: t("footer.legalLabel") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("footer.privacy") })).toBeInTheDocument();
  });

  it("says under the button, on phones, that signing in accepts the terms and the privacy policy", () => {
    renderLogin();
    const consent = screen.getByTestId("login-consent");
    expect(consent).toHaveTextContent("Prijavom prihvatate Uslove korištenja i Politiku privatnosti.");
    expect(consent).toHaveClass("sm:hidden", "text-center");
    // Right under Prijavi se.
    expect(screen.getByRole("button", { name: t("auth.loginButton") }).nextElementSibling).toBe(consent);
    // Both names link to the footer's pages (the same addresses).
    const links = within(consent).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Uslove korištenja", "Politiku privatnosti"]);
    for (const link of links) expect(link).toHaveAttribute("href", "#");
  });

  it("logs in and goes to the dashboard", async () => {
    apiMock.post.mockResolvedValue({ data: { user: makeUser() } });
    renderLogin();

    await submit("amir@test.com", "test12345");
    expect(apiMock.post).toHaveBeenCalledWith("/auth/login", { email: "amir@test.com", password: "test12345" });
    expect(await screen.findByTestId("location")).toHaveTextContent("/dashboard");
  });

  it("shows an error for wrong credentials", async () => {
    apiMock.post.mockRejectedValue(axiosError(400, "Incorrect email or password."));
    renderLogin();

    await submit("amir@test.com", "wrong");
    expect(await screen.findByText(t("auth.loginError"))).toBeInTheDocument();
    expect(screen.queryByTestId("location")).not.toBeInTheDocument();
  });

  it("shows the server's reason for a blocked account", async () => {
    apiMock.post.mockRejectedValue(axiosError(403, "Your account is blocked. Reason: Kršenje pravila"));
    renderLogin();

    await submit("amir@test.com", "test12345");
    expect(await screen.findByText("Your account is blocked. Reason: Kršenje pravila")).toBeInTheDocument();
  });

  it("shows the server's message after too many failed attempts", async () => {
    apiMock.post.mockRejectedValue(axiosError(429, "Too many requests. Please try again later."));
    renderLogin();

    await submit("amir@test.com", "test12345");
    expect(await screen.findByText("Too many requests. Please try again later.")).toBeInTheDocument();
    expect(screen.queryByText(t("auth.loginError"))).not.toBeInTheDocument();
  });

  it("does not offer registration, since an admin creates business accounts", () => {
    renderLogin();
    expect(document.querySelector('a[href="/register"]')).toBeNull();
    expect(screen.getByText(t("auth.accountByAdmin"))).toBeInTheDocument();
    expect(screen.queryByText(t("auth.registrationClosed"))).not.toBeInTheDocument();
  });

  it("explains why /register sent the visitor here", () => {
    renderWithProviders(<LoginPage />, { route: "/login", path: "/login", state: { registrationClosed: true } });
    expect(screen.getByText(t("auth.registrationClosed"))).toBeInTheDocument();
  });
});

describe("RegisterPage", () => {
  const renderRegister = () => renderWithProviders(<RegisterPage />, { route: "/register", path: "/register" });

  const fill = async () => {
    await userEvent.click(screen.getByRole("button", { name: t("auth.restaurantRole") }));
    await userEvent.type(screen.getByLabelText(t("auth.firstName")), "Lejla");
    await userEvent.type(screen.getByLabelText(t("auth.lastName")), "Softić");
    await userEvent.type(screen.getByLabelText(t("auth.email")), "lejla@test.com");
    await userEvent.type(screen.getByLabelText(t("auth.password")), "test12345");
    await userEvent.click(screen.getByRole("button", { name: t("auth.registerButton") }));
  };

  it("registers with the chosen role and goes to login", async () => {
    apiMock.post.mockResolvedValue({ data: { message: "Registration successful." } });
    renderRegister();

    await fill();
    expect(apiMock.post).toHaveBeenCalledWith("/auth/register", {
      first_name: "Lejla",
      last_name: "Softić",
      email: "lejla@test.com",
      password: "test12345",
      role: "RESTAURANT",
    });
    expect(await screen.findByTestId("location")).toHaveTextContent("/login");
  });

  it("shows the server's reason when registration fails", async () => {
    apiMock.post.mockRejectedValue(axiosError(400, "A user with this email already exists."));
    renderRegister();

    await fill();
    await waitFor(() => expect(screen.getByText("A user with this email already exists.")).toBeInTheDocument());
  });

  it("falls back to a generic error when the server gives no reason", async () => {
    apiMock.post.mockRejectedValue(new Error("network"));
    renderRegister();

    await fill();
    await waitFor(() => expect(screen.getByText(t("auth.registrationError"))).toBeInTheDocument());
  });
});

describe("LoginPage demo card", () => {
  const DEMO = {
    demoMode: true,
    demo: {
      accounts: [
        { role: "RESTAURANT", email: "demo.restoran@josvrijedi.ba" },
        { role: "STORE", email: "demo.trgovina@josvrijedi.ba" },
        { role: "COMPANY", email: "demo.firma@josvrijedi.ba" },
        { role: "ADMIN", email: "demo.admin@josvrijedi.ba" },
      ],
      password: "demo-lozinka-1",
      protectedEmails: ["demo.restoran@josvrijedi.ba"],
    },
  };
  const renderLogin = (config: unknown) =>
    renderWithProviders(<LoginPage />, { route: "/login", path: "/login", get: { "/config": { config } } });

  it("is not shown outside demo mode", async () => {
    renderLogin({ demoMode: false });
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith("/config"));
    expect(screen.queryByRole("heading", { name: t("demo.card.title") })).not.toBeInTheDocument();
    expect(screen.queryByText(t("demo.card.divider"))).not.toBeInTheDocument();
  });

  it("lists the four roles in order with the shared password in demo mode", async () => {
    renderLogin(DEMO);
    const card = (await screen.findByRole("heading", { name: t("demo.card.title") })).closest("section")!;
    expect(within(card).getByText(t("demo.card.subtitle"))).toBeInTheDocument();
    const rows = within(card).getAllByRole("listitem");
    expect(rows.map((row) => within(row).getByText(/@josvrijedi.ba$/).textContent)).toEqual(
      DEMO.demo.accounts.map((account) => account.email),
    );
    expect(within(rows[0]!).getByText(t("demo.card.roles.RESTAURANT.name"))).toBeInTheDocument();
    expect(within(rows[3]!).getByText(t("demo.card.roles.ADMIN.name"))).toBeInTheDocument();
    expect(within(card).getByText("demo-lozinka-1")).toBeInTheDocument();
  });

  it("logs in with a row's account through the normal login", async () => {
    apiMock.post.mockResolvedValue({ data: { user: makeUser({ role: "STORE" }) } });
    renderLogin(DEMO);
    const name = t("demo.card.loginAs", { role: t("demo.card.roles.STORE.name") });
    await userEvent.click(await screen.findByRole("button", { name }));
    expect(apiMock.post).toHaveBeenCalledWith("/auth/login", {
      email: "demo.trgovina@josvrijedi.ba",
      password: "demo-lozinka-1",
    });
    expect(await screen.findByTestId("location")).toHaveTextContent("/dashboard");
  });

  it("copies the password and says so", async () => {
    const user = userEvent.setup();
    renderLogin(DEMO);
    await user.click(await screen.findByRole("button", { name: t("demo.card.copy") }));
    expect(await navigator.clipboard.readText()).toBe("demo-lozinka-1");
    expect(screen.getByRole("status")).toHaveTextContent(t("demo.card.copied"));
  });
});
