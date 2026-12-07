import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";
import type { Role } from "../types/index.js";

// Every page except the login page is loaded on demand (code splitting). The loaders are defined once
// here: App.tsx builds its lazy routes from them, and the prefetching (routes/prefetch.ts) calls the
// same imports, so a prefetched page renders without a fallback. Which pages share a chunk (the admin
// panel, the headquarters' pages) is set in vite.config.ts.
type PageModule = { default: ComponentType };
type Loader = () => Promise<PageModule>;

// The admin panel and the headquarters' pages: one import each, so each area is one chunk.
const admin = () => import("../pages/admin/index.js");
const company = () => import("../pages/company/index.js");

export const PAGE_LOADERS = {
  // The app's frame (header, rail, footer, contexts): not needed on the login page.
  layout: () => import("../components/Layout.js"),
  // Pages without a session.
  forgotPassword: () => import("../pages/ForgotPasswordPage.js"),
  resetPassword: () => import("../pages/ResetPasswordPage.js"),
  notFound: () => import("../pages/NotFoundPage.js"),
  // The role homes: DashboardPage loads only the user's one.
  dashboard: () => import("../pages/DashboardPage.js"),
  storeHome: () => import("../pages/StoreDashboardPage.js"),
  restaurantHome: () => import("../pages/RestaurantDashboardPage.js"),
  companyHome: () => company().then((pages) => ({ default: pages.CompanyOverviewPage })),
  // Store.
  addProduct: () => import("../pages/AddProductPage.js"),
  importProducts: () => import("../pages/ImportProductsPage.js"),
  myProducts: () => import("../pages/MyProductsPage.js"),
  editProduct: () => import("../pages/EditProductPage.js"),
  storeOrders: () => import("../pages/StoreOrdersPage.js"),
  handover: () => import("../pages/HandoverPage.js"),
  packing: () => import("../pages/PreparationPage.js"),
  credits: () => import("../pages/CreditsPage.js"),
  // Restaurant.
  search: () => import("../pages/SearchPage.js"),
  stores: () => import("../pages/StoresPage.js"),
  storeDetails: () => import("../pages/StoreDetailsPage.js"),
  myOrders: () => import("../pages/MyOrdersPage.js"),
  cart: () => import("../pages/CartPage.js"),
  // Shared by the business roles (or every role).
  reports: () => import("../pages/ReportsPage.js"),
  myProfile: () => import("../pages/MyProfilePage.js"),
  donateFood: () => import("../pages/DonateFoodPage.js"),
  addDonation: () => import("../pages/AddDonationPage.js"),
  editDonation: () => import("../pages/EditDonationPage.js"),
  sponsor: () => import("../pages/SponsorPage.js"),
  notifications: () => import("../pages/NotificationsPage.js"),
  productDetails: () => import("../pages/ProductDetailsPage.js"),
  orderDetails: () => import("../pages/OrderDetailsPage.js"),
  // Admin (one chunk).
  adminHome: () => admin().then((pages) => ({ default: pages.AdminDashboardPage })),
  adminUsers: () => admin().then((pages) => ({ default: pages.AdminUsersPage })),
  adminUserDetails: () => admin().then((pages) => ({ default: pages.AdminUserDetailsPage })),
  adminCreateUser: () => admin().then((pages) => ({ default: pages.AdminCreateUserPage })),
  adminProducts: () => admin().then((pages) => ({ default: pages.AdminProductsPage })),
  adminDonations: () => admin().then((pages) => ({ default: pages.AdminDonationsPage })),
  adminOrders: () => admin().then((pages) => ({ default: pages.AdminOrdersPage })),
  adminOrderDetails: () => admin().then((pages) => ({ default: pages.AdminOrderDetailsPage })),
  adminProblems: () => admin().then((pages) => ({ default: pages.AdminProblemsPage })),
  adminAnnouncements: () => admin().then((pages) => ({ default: pages.AdminAnnouncementsPage })),
  adminActions: () => admin().then((pages) => ({ default: pages.AdminActionsPage })),
  adminCredits: () => admin().then((pages) => ({ default: pages.AdminCreditsPage })),
  adminCreditRequests: () => admin().then((pages) => ({ default: pages.AdminCreditRequestsPage })),
  adminCompanies: () => admin().then((pages) => ({ default: pages.AdminCompaniesPage })),
  adminCreateCompany: () => admin().then((pages) => ({ default: pages.AdminCreateCompanyPage })),
  adminCompanyDetails: () => admin().then((pages) => ({ default: pages.AdminCompanyDetailsPage })),
  // Company headquarters (one chunk).
  companyProfile: () => company().then((pages) => ({ default: pages.CompanyProfilePage })),
  companyBranches: () => company().then((pages) => ({ default: pages.CompanyBranchesPage })),
  companyCreateBranch: () => company().then((pages) => ({ default: pages.CompanyCreateBranchPage })),
  companyBranchDetails: () => company().then((pages) => ({ default: pages.CompanyBranchDetailsPage })),
  companyCredits: () => company().then((pages) => ({ default: pages.CompanyCreditsPage })),
  companyReports: () => company().then((pages) => ({ default: pages.CompanyReportsPage })),
  // Development tools only (DEV_TOOLS): the mock delivery's tracking page.
  devTracking: () => import("../pages/dev/DevTrackingPage.js"),
} satisfies Record<string, Loader>;

export type PageName = keyof typeof PAGE_LOADERS;

// The lazy component of every page, built once.
export const PAGES = {} as Record<PageName, LazyExoticComponent<ComponentType>>;
for (const name of Object.keys(PAGE_LOADERS) as PageName[]) {
  PAGES[name] = lazy<ComponentType>(PAGE_LOADERS[name]);
}

// Each role's home page (what /dashboard renders, or /admin for an admin).
export const HOME_PAGE: Record<Role, PageName> = {
  STORE: "storeHome",
  RESTAURANT: "restaurantHome",
  COMPANY: "companyHome",
  ADMIN: "adminHome",
};

// The navigation's addresses (sidebar, drawer, bottom bar) and the page each one opens, for the
// prefetch on hover and idle. /dashboard depends on the role (HOME_PAGE).
export const NAV_PAGES: Record<string, PageName> = {
  "/my-products": "myProducts",
  "/orders": "storeOrders",
  "/packing": "packing",
  "/pickups": "handover",
  "/credits": "credits",
  "/reports": "reports",
  "/donate-food": "donateFood",
  "/sponsor": "sponsor",
  "/search": "search",
  "/stores": "stores",
  "/my-orders": "myOrders",
  "/cart": "cart",
  "/my-profile": "myProfile",
  "/notifications": "notifications",
  "/company/branches": "companyBranches",
  "/company/credits": "companyCredits",
  "/company/reports": "companyReports",
  "/company/profile": "companyProfile",
  "/admin": "adminHome",
  "/admin/users": "adminUsers",
  "/admin/users/new": "adminCreateUser",
  "/admin/companies": "adminCompanies",
  "/admin/products": "adminProducts",
  "/admin/orders": "adminOrders",
  "/admin/donations": "adminDonations",
  "/admin/credits": "adminCredits",
  "/admin/credit-requests": "adminCreditRequests",
  "/admin/announcements": "adminAnnouncements",
  "/admin/actions": "adminActions",
};

// The pages a role most likely opens next, prefetched when the browser is idle after the home page.
export const LIKELY_NEXT: Record<Role, PageName[]> = {
  STORE: ["myProducts", "storeOrders", "orderDetails", "productDetails", "handover", "packing"],
  RESTAURANT: ["search", "stores", "storeDetails", "myOrders", "cart", "productDetails", "orderDetails"],
  COMPANY: ["companyBranches", "companyCredits", "companyBranchDetails"],
  // The admin panel is one chunk, already loaded with its home.
  ADMIN: [],
};
