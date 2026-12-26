import { type ReactNode } from "react";
import { Route, Switch, Redirect } from "wouter";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "./contexts/ThemeContext";
import ErrorBoundary from "./components/ErrorBoundary";
import AppShell from "./components/erp/AppShell";
import { LoadingBlock } from "./components/erp/kit";
import { useAuth } from "./_core/hooks/useAuth";
import { can, type Module } from "@shared/erp";
import { LoginScreen, AwaitingAccess } from "./pages/Login";
import { Storefront } from "./pages/Storefront";
import { ClientAuth } from "./pages/ClientAuth";
import { ClientPortal } from "./pages/ClientPortal";
import NotFound from "./pages/NotFound";
import Dashboard from "./pages/Dashboard";
import Products from "./pages/Products";
import Inventory from "./pages/Inventory";
import { Suppliers, Customers } from "./pages/Parties";
import { Purchases, PurchaseForm, PurchaseView } from "./pages/Purchases";
import { Production, ProductionForm, ProductionView } from "./pages/Production";
import { SalesList, SalesForm, SalesView } from "./pages/Sales";
import { Transport, Challan } from "./pages/Transport";
import Payments from "./pages/Payments";
import Expenses from "./pages/Expenses";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import Users from "./pages/Users";
import Notifications from "./pages/Notifications";

function Access({ module, children }: { module: Module; children: ReactNode }) {
  const { user } = useAuth();
  if (!can(user?.role ?? "user", module, "read"))
    return (
      <div className="ledger-card p-8">
        <h1 className="font-display text-xl text-olive font-bold">
          This ledger is restricted
        </h1>
        <p className="text-sm text-muted-foreground mt-3">
          Your staff role does not have access to this section. Ask your Admin
          if you need it.
        </p>
      </div>
    );
  return <>{children}</>;
}

function Root() {
  const { user } = useAuth();
  if (!can(user?.role ?? "user", "dashboard", "read"))
    return (
      <Redirect
        to={user?.role === "stores" ? "/inventory" : "/sales/invoices"}
      />
    );
  return <Dashboard />;
}

function Router() {
  return (
    <Switch>
      <Route path="/dashboard" component={Root} />
      <Route path="/products">
        <Access module="products">
          <Products />
        </Access>
      </Route>
      <Route path="/inventory">
        <Access module="inventory">
          <Inventory />
        </Access>
      </Route>
      <Route path="/suppliers">
        <Access module="suppliers">
          <Suppliers />
        </Access>
      </Route>
      <Route path="/customers">
        <Access module="customers">
          <Customers />
        </Access>
      </Route>
      <Route path="/purchases/new-order">
        <Access module="purchases">
          <PurchaseForm kind="order" />
        </Access>
      </Route>
      <Route path="/purchases/new-bill">
        <Access module="purchases">
          <PurchaseForm kind="bill" />
        </Access>
      </Route>
      <Route path="/purchases/orders/:id">
        {p => (
          <Access module="purchases">
            <PurchaseView kind="order" id={Number(p.id)} />
          </Access>
        )}
      </Route>
      <Route path="/purchases/bills/:id">
        {p => (
          <Access module="purchases">
            <PurchaseView kind="bill" id={Number(p.id)} />
          </Access>
        )}
      </Route>
      <Route path="/purchases">
        <Access module="purchases">
          <Purchases />
        </Access>
      </Route>
      <Route path="/production/new">
        <Access module="production">
          <ProductionForm />
        </Access>
      </Route>
      <Route path="/production/:id">
        {p => (
          <Access module="production">
            <ProductionView id={Number(p.id)} />
          </Access>
        )}
      </Route>
      <Route path="/production">
        <Access module="production">
          <Production />
        </Access>
      </Route>
      {(["quotations", "orders", "invoices"] as const).flatMap((plural, i) => {
        const type = (["quotation", "order", "invoice"] as const)[i];
        return [
          <Route key={`${plural}-new`} path={`/sales/${plural}/new`}>
            <Access module="sales">
              <SalesForm type={type} />
            </Access>
          </Route>,
          <Route key={`${plural}-detail`} path={`/sales/${plural}/:id`}>
            {p => (
              <Access module="sales">
                <SalesView type={type} id={Number(p.id)} />
              </Access>
            )}
          </Route>,
          <Route key={plural} path={`/sales/${plural}`}>
            <Access module="sales">
              <SalesList type={type} />
            </Access>
