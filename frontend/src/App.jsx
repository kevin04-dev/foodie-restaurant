import { useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { useAuth, homeFor } from "./store/auth";
import { useCart } from "./store/cart";
import { onSessionExpired } from "./services/api";
import { usePublicStore } from "./services/store";
import { usePersonal } from "./store/personal";
import StoreLayout from "./layouts/StoreLayout";
import AdminLayout from "./layouts/AdminLayout";
import Home from "./pages/Home";
import Menu from "./pages/Menu";
import { Login, Register, ForgotPassword } from "./pages/Auth";
import Checkout from "./pages/Checkout";
import { OrdersList, OrderDetail, TrackOrder } from "./pages/Orders";
import Account from "./pages/Account";
import { Offers, About, Contact, Legal } from "./pages/Static";
import Faq from "./pages/Faq";
import PublicReviews from "./pages/Reviews";
import Dashboard from "./pages/admin/Dashboard";
import Products from "./pages/admin/Products";
import Categories from "./pages/admin/Categories";
import Collections from "./pages/admin/Collections";
import AdminOrders from "./pages/admin/Orders";
import Reports from "./pages/admin/Reports";
import {
  Customers,
  Promotions,
  Inventory,
  Payments,
  Reviews,
  Staff,
  Settings,
} from "./pages/admin/Misc";
import Kitchen from "./pages/Kitchen";
import Delivery from "./pages/Delivery";
import Platform from "./pages/Platform";
import POS from "./pages/admin/POS";
import Analytics from "./pages/admin/Analytics";
import Loyalty from "./pages/admin/Loyalty";
import Tables from "./pages/admin/Tables";
import Branches from "./pages/admin/Branches";
import Employees from "./pages/admin/Employees";
import Subscription from "./pages/admin/Subscription";
import AIAssistant from "./pages/admin/AIAssistant";
import WhatsApp from "./pages/admin/WhatsApp";
import CustomerLoyalty from "./pages/CustomerLoyalty";
import TableOrder from "./pages/TableOrder";

const STAFF_ROLES = ["RESTAURANT_OWNER", "RESTAURANT_ADMIN", "CASHIER"];

function Protected({ children, roles }) {
  const user = useAuth((s) => s.user);
  const hydrating = useAuth((s) => s.hydrating);
  const location = useLocation();
  // Wait for the persisted session to be validated before deciding, otherwise a
  // page refresh would bounce a legitimately signed-in user to /login.
  if (hydrating) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-sm text-neutral-500">
        Checking your session…
      </div>
    );
  }
  if (!user)
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname + location.search }}
        replace
      />
    );
  // Wrong role for this area: send them to their own home rather than "/",
  // which for a staff member would loop straight back into a guard.
  if (roles && !roles.includes(user.role))
    return <Navigate to={homeFor(user)} replace />;
  return children;
}

function Boot() {
  const hydrate = useAuth((s) => s.hydrate);
  const clearSession = useAuth((s) => s.clearSession);
  const user = useAuth((s) => s.user);
  const loadCart = useCart((s) => s.load);
  const loadStore = usePublicStore();
  useEffect(() => {
    loadStore.load();
    // Only re-validate when there is actually a token to validate. A cached user
    // without a token is a false session and would otherwise hang on hydration.
    if (localStorage.getItem("fp_token")) hydrate();
  }, []);
  // An expired token + refresh cookie must drop the cached user immediately.
  useEffect(() => onSessionExpired(() => clearSession()), []);
  useEffect(() => {
    if (user) {
      loadCart();
      usePersonal.getState().load();
    }
  }, [user?.id]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <Boot />
      <Routes>
        {/* Storefront */}
        <Route element={<StoreLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/menu" element={<Menu />} />
          <Route path="/offers" element={<Offers />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/reviews" element={<PublicReviews />} />
          <Route path="/terms" element={<Legal type="terms" />} />
          <Route path="/privacy" element={<Legal type="privacy" />} />
          <Route path="/track" element={<TrackOrder />} />
          <Route path="/t/:slug/:token" element={<TableOrder />} />
          <Route
            path="/checkout"
            element={
              <Protected>
                <Checkout />
              </Protected>
            }
          />
          <Route
            path="/orders/:id"
            element={
              <Protected>
                <OrderDetail />
              </Protected>
            }
          />
          <Route
            path="/account"
            element={
              <Protected>
                <Account />
              </Protected>
            }
          />
          <Route
            path="/account/orders"
            element={
              <Protected>
                <OrdersList />
              </Protected>
            }
          />
          <Route
            path="/account/loyalty"
            element={
              <Protected>
                <CustomerLoyalty />
              </Protected>
            }
          />
        </Route>

        {/* Auth */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />

        {/* Admin */}
        <Route
          path="/admin"
          element={
            <Protected roles={STAFF_ROLES}>
              <AdminLayout />
            </Protected>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="pos" element={<POS />} />
          <Route path="products" element={<Products />} />
          <Route path="categories" element={<Categories />} />
          <Route path="collections" element={<Collections />} />
          <Route path="customers" element={<Customers />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="promotions" element={<Promotions />} />
          <Route path="payments" element={<Payments />} />
          <Route path="reports" element={<Reports />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="loyalty" element={<Loyalty />} />
          <Route path="tables" element={<Tables />} />
          <Route path="branches" element={<Branches />} />
          <Route path="employees" element={<Employees />} />
          <Route path="subscription" element={<Subscription />} />
          <Route path="assistant" element={<AIAssistant />} />
          <Route path="whatsapp" element={<WhatsApp />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="staff" element={<Staff />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        {/* Operations */}
        <Route
          path="/kitchen"
          element={
            <Protected
              roles={[
                "KITCHEN_STAFF",
                "RESTAURANT_OWNER",
                "RESTAURANT_ADMIN",
                "CASHIER",
              ]}
            >
              <Kitchen />
            </Protected>
          }
        />
        <Route
          path="/delivery"
          element={
            <Protected
              roles={["DELIVERY_STAFF", "RESTAURANT_OWNER", "RESTAURANT_ADMIN"]}
            >
              <Delivery />
            </Protected>
          }
        />
        <Route
          path="/platform"
          element={
            <Protected roles={["PLATFORM_SUPER_ADMIN"]}>
              <Platform />
            </Protected>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
