import { type ReactNode } from "react";
import { Route, Switch, Redirect, useLocation } from "wouter";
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
import Distributors from "./pages/Distributors";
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

function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== "admin")
    return (
      <div className="ledger-card p-8">
        <h1 className="font-display text-xl text-olive font-bold">
          Administrator access required
        </h1>
        <p className="text-sm text-muted-foreground mt-3">
          Distributor applications are restricted to the manufacturer
          administrator.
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
      <Route path="/" component={Root} />
      <Route path="/dashboard" component={Root} />
      <Route path="/products">
        <Access module="products">
          <Products />
        </Access>
      </Route>
      <Route path="/distributors">
        <Access module="users">
          <AdminOnly>
            <Distributors />
          </AdminOnly>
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
      <Route path="/sales/quotations/new">
        <Access module="sales">
          <SalesForm type="quotation" />
        </Access>
      </Route>
      <Route path="/sales/quotations/:id">
        {p => (
          <Access module="sales">
            <SalesView type="quotation" id={Number(p.id)} />
          </Access>
        )}
      </Route>
      <Route path="/sales/quotations">
        <Access module="sales">
          <SalesList type="quotation" />
        </Access>
      </Route>
      <Route path="/sales/orders/new">
        <Access module="sales">
          <SalesForm type="order" />
        </Access>
      </Route>
      <Route path="/sales/orders/:id">
        {p => (
          <Access module="sales">
            <SalesView type="order" id={Number(p.id)} />
          </Access>
        )}
      </Route>
      <Route path="/sales/orders">
        <Access module="sales">
          <SalesList type="order" />
        </Access>
      </Route>
      <Route path="/sales/invoices/new">
        <Access module="sales">
          <SalesForm type="invoice" />
        </Access>
      </Route>
      <Route path="/sales/invoices/:id">
        {p => (
          <Access module="sales">
            <SalesView type="invoice" id={Number(p.id)} />
          </Access>
        )}
      </Route>
      <Route path="/sales/invoices">
        <Access module="sales">
          <SalesList type="invoice" />
        </Access>
      </Route>
      <Route path="/transport/challan/:id">
        {p => (
          <Access module="transport">
            <Challan id={Number(p.id)} />
          </Access>
        )}
      </Route>
      <Route path="/transport">
        <Access module="transport">
          <Transport />
        </Access>
      </Route>
      <Route path="/payments">
        <Access module="payments">
          <Payments />
        </Access>
      </Route>
      <Route path="/expenses">
        <Access module="expenses">
          <Expenses />
        </Access>
      </Route>
      <Route path="/reports">
        <Access module="reports">
          <Reports />
        </Access>
      </Route>
      <Route path="/settings">
        <Access module="settings">
          <Settings />
        </Access>
      </Route>
      <Route path="/users">
        <Access module="users">
          <Users />
        </Access>
      </Route>
      <Route path="/notifications">
        <Access module="dashboard">
          <Notifications />
        </Access>
      </Route>
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function Content() {
  const { user, loading, error, refresh } = useAuth();

  if (loading)
    return (
      <div className="max-w-xl mx-auto p-8">
        <LoadingBlock />
      </div>
    );

  if (error)
    return (
      <div className="max-w-lg m-auto p-8">
        <h1 className="font-display text-xl">Unable to open the ledger</h1>
        <p className="my-4 text-muted-foreground">
          We could not verify your staff session. Please retry.
        </p>
        <button className="underline text-primary" onClick={() => refresh()}>
          Retry sign-in check
        </button>
      </div>
    );

  if (!user) return <Redirect to="/staff-login" />;

  if (user.isClient) {
    const approvalStatus = (user as any).approvalStatus;
    if (approvalStatus && approvalStatus !== "approved")
      return <AwaitingAccess />;
    return (
      <Switch>
        <Route path="/portal" component={ClientPortal} />
        <Route path="/store" component={Storefront} />
        <Route>
          <Redirect to="/portal" />
        </Route>
      </Switch>
    );
  }

  if (user.role === "user") return <AwaitingAccess />;

  return (
    <AppShell>
      <Router />
    </AppShell>
  );
}

function PublicRouter() {
  const { user, loading } = useAuth();
  const [location] = useLocation();

  // Public catalogue routes must not become a dashboard or login redirect
  // merely because a staff or client session exists.
  if (location === "/" || location === "/store") return <Storefront />;

  if (loading)
    return (
      <div className="max-w-xl mx-auto p-8">
        <LoadingBlock />
      </div>
    );

  if (location === "/staff-login") {
    return user ? (
      <Redirect to={user.isClient ? "/portal" : "/dashboard"} />
    ) : (
      <LoginScreen />
    );
  }

  if (location === "/client-auth") {
    if (!user) return <ClientAuth />;
    const approvalStatus = (user as any).approvalStatus;
    if (user.isClient && approvalStatus && approvalStatus !== "approved")
      return <AwaitingAccess />;
    return <Redirect to={user.isClient ? "/portal" : "/dashboard"} />;
  }

  if (!user) return <Redirect to="/staff-login" />;

  return <Content />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster richColors />
          <PublicRouter />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
