import { Suspense } from 'react';
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';
import LoginPage from './pages/LoginPage.js';
import ProtectedRoute from './components/ProtectedRoute.js';
import PublicRoute from './components/PublicRoute.js';
import LoadingSpinner from './components/LoadingSpinner.js';
import ChunkErrorBoundary from './components/ChunkErrorBoundary.js';
import { DEV_TOOLS } from './utils/devTools.js';
import { PAGES } from './routes/lazyPages.js';

// Every page but the login page is loaded on demand (routes/lazyPages.ts). The pages inside the
// layout suspend inside it (Layout's own Suspense around <Outlet />), so the header, rail and footer
// stay; this boundary covers the layout itself and the pages outside it.
const {
  layout: Layout,
  forgotPassword: ForgotPasswordPage,
  resetPassword: ResetPasswordPage,
  notFound: NotFoundPage,
  dashboard: DashboardPage,
  addProduct: AddProductPage,
  importProducts: ImportProductsPage,
  myProducts: MyProductsPage,
  editProduct: EditProductPage,
  storeOrders: StoreOrdersPage,
  handover: HandoverPage,
  packing: PreparationPage,
  credits: CreditsPage,
  search: SearchPage,
  stores: StoresPage,
  storeDetails: StoreDetailsPage,
  myOrders: MyOrdersPage,
  cart: CartPage,
  reports: ReportsPage,
  myProfile: MyProfilePage,
  donateFood: DonateFoodPage,
  addDonation: AddDonationPage,
  editDonation: EditDonationPage,
  sponsor: SponsorPage,
  notifications: NotificationsPage,
  productDetails: ProductDetailsPage,
  orderDetails: OrderDetailsPage,
  adminHome: AdminDashboardPage,
  adminUsers: AdminUsersPage,
  adminUserDetails: AdminUserDetailsPage,
  adminCreateUser: AdminCreateUserPage,
  adminProducts: AdminProductsPage,
  adminDonations: AdminDonationsPage,
  adminOrders: AdminOrdersPage,
  adminOrderDetails: AdminOrderDetailsPage,
  adminProblems: AdminProblemsPage,
  adminAnnouncements: AdminAnnouncementsPage,
  adminActions: AdminActionsPage,
  adminCredits: AdminCreditsPage,
  adminCreditRequests: AdminCreditRequestsPage,
  adminCompanies: AdminCompaniesPage,
  adminCreateCompany: AdminCreateCompanyPage,
  adminCompanyDetails: AdminCompanyDetailsPage,
  companyProfile: CompanyProfilePage,
  companyBranches: CompanyBranchesPage,
  companyCreateBranch: CompanyCreateBranchPage,
  companyBranchDetails: CompanyBranchDetailsPage,
  companyCredits: CompanyCreditsPage,
  companyReports: CompanyReportsPage,
  devTracking: DevTrackingPage,
} = PAGES;

function App() {
  return (
    <BrowserRouter>
      <ChunkErrorBoundary fullScreen>
      <Suspense fallback={<LoadingSpinner fullScreen />}>
      <Routes>
        <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
        <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />
        {/* The emailed link works with or without a session (the reset ends every session anyway). */}
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        {/* The invitation link: the same page, worded for a first password. */}
        <Route path="/set-password" element={<ResetPasswordPage />} />
        {/* Store and restaurant accounts are created by an admin. RegisterPage stays for the planned public roles. */}
        <Route path="/register" element={<Navigate to="/login" replace state={{ registrationClosed: true }} />} />
        {/* The bare address goes to the dashboard; ProtectedRoute sends a visitor who is not logged in on to /login. */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<NotFoundPage />} />
        <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/add-product" element={<ProtectedRoute role="STORE"><AddProductPage /></ProtectedRoute>} />
        <Route path="/import-products" element={<ProtectedRoute role="STORE"><ImportProductsPage /></ProtectedRoute>} />
        <Route path="/my-products" element={<ProtectedRoute role="STORE"><MyProductsPage /></ProtectedRoute>} />
        <Route path="/edit-product/:id" element={<ProtectedRoute role="STORE"><EditProductPage /></ProtectedRoute>} />
        <Route path="/orders" element={<ProtectedRoute role="STORE"><StoreOrdersPage /></ProtectedRoute>} />
        <Route path="/search" element={<ProtectedRoute role="RESTAURANT"><SearchPage /></ProtectedRoute>} />
        {/* Browse products became Search; old links and bookmarks still land there. */}
        <Route path="/browse-products" element={<Navigate to="/search" replace />} />
        <Route path="/stores" element={<ProtectedRoute role="RESTAURANT"><StoresPage /></ProtectedRoute>} />
        <Route path="/stores/:id" element={<ProtectedRoute role="RESTAURANT"><StoreDetailsPage /></ProtectedRoute>} />
        <Route path="/my-orders" element={<ProtectedRoute role="RESTAURANT"><MyOrdersPage /></ProtectedRoute>} />
        <Route path="/cart" element={<ProtectedRoute role="RESTAURANT"><CartPage /></ProtectedRoute>} />
        {/* Pickups is the store's page; a restaurant follows its orders on My orders. */}
        <Route path="/pickups" element={<ProtectedRoute role="STORE" redirectTo={{ RESTAURANT: "/my-orders" }}><HandoverPage /></ProtectedRoute>} />
        <Route path="/packing" element={<ProtectedRoute role="STORE"><PreparationPage /></ProtectedRoute>} />
        <Route path="/reports" element={<ProtectedRoute role={["STORE", "RESTAURANT"]}><ReportsPage /></ProtectedRoute>} />
        <Route path="/credits" element={<ProtectedRoute role="STORE"><CreditsPage /></ProtectedRoute>} />
        <Route path="/my-profile" element={<MyProfilePage />} />
        <Route path="/donate-food" element={<ProtectedRoute role={["STORE", "RESTAURANT"]}><DonateFoodPage /></ProtectedRoute>} />
        <Route path="/donate-food/new" element={<ProtectedRoute role={["STORE", "RESTAURANT"]}><AddDonationPage /></ProtectedRoute>} />
        <Route path="/donate-food/:id/edit" element={<ProtectedRoute role={["STORE", "RESTAURANT"]}><EditDonationPage /></ProtectedRoute>} />
        <Route path="/sponsor" element={<ProtectedRoute role={["STORE", "RESTAURANT"]}><SponsorPage /></ProtectedRoute>} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/products/:id" element={<ProtectedRoute role={["STORE", "RESTAURANT"]}><ProductDetailsPage /></ProtectedRoute>} />
        <Route path="/orders/:id" element={<ProtectedRoute role={["STORE", "RESTAURANT"]}><OrderDetailsPage /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute role="ADMIN"><AdminDashboardPage /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute role="ADMIN"><AdminUsersPage /></ProtectedRoute>} />
        <Route path="/admin/users/new" element={<ProtectedRoute role="ADMIN"><AdminCreateUserPage /></ProtectedRoute>} />
        <Route path="/admin/users/:id" element={<ProtectedRoute role="ADMIN"><AdminUserDetailsPage /></ProtectedRoute>} />
        <Route path="/admin/products" element={<ProtectedRoute role="ADMIN"><AdminProductsPage /></ProtectedRoute>} />
        <Route path="/admin/donations" element={<ProtectedRoute role="ADMIN"><AdminDonationsPage /></ProtectedRoute>} />
        <Route path="/admin/orders" element={<ProtectedRoute role="ADMIN"><AdminOrdersPage /></ProtectedRoute>} />
        <Route path="/admin/orders/:id" element={<ProtectedRoute role="ADMIN"><AdminOrderDetailsPage /></ProtectedRoute>} />
        <Route path="/admin/problems" element={<ProtectedRoute role="ADMIN"><AdminProblemsPage /></ProtectedRoute>} />
        <Route path="/admin/announcements" element={<ProtectedRoute role="ADMIN"><AdminAnnouncementsPage /></ProtectedRoute>} />
        <Route path="/admin/actions" element={<ProtectedRoute role="ADMIN"><AdminActionsPage /></ProtectedRoute>} />
        <Route path="/admin/credits" element={<ProtectedRoute role="ADMIN"><AdminCreditsPage /></ProtectedRoute>} />
        <Route path="/admin/credit-requests" element={<ProtectedRoute role="ADMIN"><AdminCreditRequestsPage /></ProtectedRoute>} />
        <Route path="/admin/companies" element={<ProtectedRoute role="ADMIN"><AdminCompaniesPage /></ProtectedRoute>} />
        <Route path="/admin/companies/new" element={<ProtectedRoute role="ADMIN"><AdminCreateCompanyPage /></ProtectedRoute>} />
        <Route path="/admin/companies/:id" element={<ProtectedRoute role="ADMIN"><AdminCompanyDetailsPage /></ProtectedRoute>} />
        <Route path="/company/profile" element={<ProtectedRoute role="COMPANY"><CompanyProfilePage /></ProtectedRoute>} />
        <Route path="/company/branches" element={<ProtectedRoute role="COMPANY"><CompanyBranchesPage /></ProtectedRoute>} />
        <Route path="/company/branches/new" element={<ProtectedRoute role="COMPANY"><CompanyCreateBranchPage /></ProtectedRoute>} />
        <Route path="/company/branches/:id" element={<ProtectedRoute role="COMPANY"><CompanyBranchDetailsPage /></ProtectedRoute>} />
        <Route path="/company/credits" element={<ProtectedRoute role="COMPANY"><CompanyCreditsPage /></ProtectedRoute>} />
        <Route path="/company/reports" element={<ProtectedRoute role="COMPANY"><CompanyReportsPage /></ProtectedRoute>} />
        {/* Development tools (DEV_TOOLS), like the order page's courier panel: the mock delivery's tracking page (its tracking_url). */}
        {DEV_TOOLS && (
          <Route
            path="/dev/tracking/:deliveryId"
            element={<ProtectedRoute role={["STORE", "RESTAURANT", "ADMIN"]}><DevTrackingPage /></ProtectedRoute>}
          />
        )}
        </Route>
      </Routes>
      </Suspense>
      </ChunkErrorBoundary>
    </BrowserRouter>
  );
}

export default App;