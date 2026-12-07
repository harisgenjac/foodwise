import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.js';
import { PAGES } from '../routes/lazyPages.js';

// Each role's home is its own chunk: only the user's one is loaded (Layout's Suspense shows the
// fallback meanwhile).
function DashboardPage() {
  const { user } = useAuth();

  if (user?.role === 'STORE') {
    return <PAGES.storeHome />;
  }

  if (user?.role === 'RESTAURANT') {
    return <PAGES.restaurantHome />;
  }

  if (user?.role === 'COMPANY') {
    return <PAGES.companyHome />;
  }

  if (user?.role === 'ADMIN') {
    return <Navigate to="/admin" replace />;
  }

  return null;
}

export default DashboardPage;
