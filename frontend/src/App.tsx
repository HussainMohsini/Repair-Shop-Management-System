import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { ReactElement } from "react";
import { AuthProvider, useAuth } from "./auth";
import { I18nProvider, useT } from "./i18n";
import Layout, { NAV } from "./components/Layout";
import Login from "./pages/Login";
import Landing from "./pages/Landing";
import BusinessSelect from "./pages/BusinessSelect";
import Dashboard from "./pages/Dashboard";
import Customers from "./pages/Customers";
import CustomerDetail from "./pages/CustomerDetail";
import Devices from "./pages/Devices";
import Repairs from "./pages/Repairs";
import RepairDetail from "./pages/RepairDetail";
import RepairNew from "./pages/RepairNew";
import Services from "./pages/Services";
import Products from "./pages/Products";
import Inventory from "./pages/Inventory";
import Suppliers from "./pages/Suppliers";
import Purchases from "./pages/Purchases";
import Invoices from "./pages/Invoices";
import InvoiceDetail from "./pages/InvoiceDetail";
import Payments from "./pages/Payments";
import Expenses from "./pages/Expenses";
import Employees from "./pages/Employees";
import MasterData from "./pages/MasterData";
import CustomFields from "./pages/CustomFields";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import Audit from "./pages/Audit";
import { Spinner } from "./components/ui";

function Guard({ children }: { children: ReactElement }) {
  const { user, business, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/welcome" />;
  if (!business) return <Navigate to="/businesses" />;
  return children;
}

/** Route-level permission guard — typing a forbidden URL shows a clean
    "no access" screen instead of a page full of API errors. */
function Perm({ perm, children }: { perm: string; children: ReactElement }) {
  const t = useT();
  const { can } = useAuth();
  if (!can(perm)) return (
    <div className="card" style={{ maxWidth: 420, margin: "60px auto", textAlign: "center" }}>
      <div style={{ fontSize: 42, marginBottom: 8 }}>🔒</div>
      <h2 style={{ margin: "0 0 6px" }}>{t("noAccessTitle")}</h2>
      <p className="muted">{t("noAccessDesc")}</p>
    </div>);
  return children;
}

/** Home sends users to the dashboard, or their first allowed section when
    the admin has removed dashboard access. */
function Home() {
  const { can } = useAuth();
  if (can("dashboard.view")) return <Dashboard />;
  const first = NAV.find((n) => n.to !== "/" && can(n.perm));
  if (first) return <Navigate to={first.to} replace />;
  return <Perm perm="__never__">{null as any}</Perm>;
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/welcome" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/businesses" element={<BusinessSelect />} />
            <Route path="/businesses/new" element={<BusinessSelect />} />
            <Route element={<Guard><Layout /></Guard>}>
              <Route path="/" element={<Home />} />
              <Route path="/customers" element={<Perm perm="customers.view"><Customers /></Perm>} />
              <Route path="/customers/:id" element={<Perm perm="customers.view"><CustomerDetail /></Perm>} />
              <Route path="/devices" element={<Perm perm="devices.view"><Devices /></Perm>} />
              <Route path="/repairs" element={<Perm perm="repairs.view"><Repairs /></Perm>} />
              <Route path="/repairs/new" element={<Perm perm="repairs.create"><RepairNew /></Perm>} />
              <Route path="/repairs/:id" element={<Perm perm="repairs.view"><RepairDetail /></Perm>} />
              <Route path="/services" element={<Perm perm="services.view"><Services /></Perm>} />
              <Route path="/products" element={<Perm perm="products.view"><Products /></Perm>} />
              <Route path="/inventory" element={<Perm perm="inventory.view"><Inventory /></Perm>} />
              <Route path="/suppliers" element={<Perm perm="suppliers.view"><Suppliers /></Perm>} />
              <Route path="/purchases" element={<Perm perm="purchases.view"><Purchases /></Perm>} />
              <Route path="/invoices" element={<Perm perm="invoices.view"><Invoices /></Perm>} />
              <Route path="/invoices/:id" element={<Perm perm="invoices.view"><InvoiceDetail /></Perm>} />
              <Route path="/payments" element={<Perm perm="payments.view"><Payments /></Perm>} />
              <Route path="/expenses" element={<Perm perm="expenses.view"><Expenses /></Perm>} />
              <Route path="/employees" element={<Perm perm="employees.view"><Employees /></Perm>} />
              <Route path="/master-data" element={<Perm perm="master_data.manage"><MasterData /></Perm>} />
              <Route path="/custom-fields" element={<Perm perm="custom_fields.manage"><CustomFields /></Perm>} />
              <Route path="/reports" element={<Perm perm="reports.view"><Reports /></Perm>} />
              {/* settings stays reachable for everyone — it holds the
                  personal change-password form; business sections inside
                  are already gated by settings.manage */}
              <Route path="/settings" element={<Settings />} />
              <Route path="/audit" element={<Perm perm="audit_logs.view"><Audit /></Perm>} />
            </Route>
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
