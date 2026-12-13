import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { ReactElement } from "react";
import { AuthProvider, useAuth } from "./auth";
import { I18nProvider } from "./i18n";
import Layout from "./components/Layout";
import Login from "./pages/Login";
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
  if (!user) return <Navigate to="/login" />;
  if (!business) return <Navigate to="/businesses" />;
  return children;
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/businesses" element={<BusinessSelect />} />
            <Route path="/businesses/new" element={<BusinessSelect />} />
            <Route element={<Guard><Layout /></Guard>}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/customers/:id" element={<CustomerDetail />} />
              <Route path="/devices" element={<Devices />} />
              <Route path="/repairs" element={<Repairs />} />
              <Route path="/repairs/new" element={<RepairNew />} />
              <Route path="/repairs/:id" element={<RepairDetail />} />
              <Route path="/services" element={<Services />} />
              <Route path="/products" element={<Products />} />
              <Route path="/inventory" element={<Inventory />} />
              <Route path="/suppliers" element={<Suppliers />} />
              <Route path="/purchases" element={<Purchases />} />
              <Route path="/invoices" element={<Invoices />} />
              <Route path="/invoices/:id" element={<InvoiceDetail />} />
              <Route path="/payments" element={<Payments />} />
              <Route path="/expenses" element={<Expenses />} />
              <Route path="/employees" element={<Employees />} />
              <Route path="/master-data" element={<MasterData />} />
              <Route path="/custom-fields" element={<CustomFields />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/audit" element={<Audit />} />
            </Route>
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
