import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCan } from "@/hooks/useMasters";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { LogoMark, Wordmark } from "./kit";
import { type Module, ROLES } from "@shared/erp";
import {
  LayoutDashboard,
  Package,
  Warehouse,
  ShoppingCart,
  Factory,
  Cog,
  Users,
  FileText,
  ClipboardList,
  Receipt,
  Truck,
  Wallet,
  Banknote,
  BarChart3,
  Settings,
  ShieldCheck,
  Bell,
  Menu,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
const GROUPS: {
  title: string;
  items: {
    to: string;
    label: string;
    module: Module;
    icon: typeof Package;
    adminOnly?: boolean;
  }[];
}[] = [
  {
    title: "Overview",
    items: [
      {
        to: "/dashboard",
        label: "Dashboard",
        module: "dashboard",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    title: "Stock",
    items: [
      { to: "/products", label: "Products", module: "products", icon: Package },
      {
        to: "/inventory",
        label: "Inventory",
        module: "inventory",
        icon: Warehouse,
      },
    ],
  },
  {
    title: "Buy & make",
    items: [
      {
        to: "/suppliers",
        label: "Suppliers",
        module: "suppliers",
        icon: Factory,
      },
      {
        to: "/purchases",
        label: "Purchases",
        module: "purchases",
        icon: ShoppingCart,
      },
      {
        to: "/production",
        label: "Production",
        module: "production",
        icon: Cog,
      },
    ],
  },
  {
    title: "Sell & deliver",
    items: [
      {
        to: "/customers",
        label: "Customers",
        module: "customers",
        icon: Users,
      },
      {
        to: "/sales/quotations",
        label: "Quotations",
        module: "sales",
        icon: FileText,
      },
      {
        to: "/sales/orders",
        label: "Sales orders",
        module: "sales",
        icon: ClipboardList,
      },
      {
        to: "/sales/invoices",
        label: "Invoices",
        module: "sales",
        icon: Receipt,
      },
      {
        to: "/transport",
        label: "Transport",
        module: "transport",
        icon: Truck,
      },
    ],
  },
  {
    title: "Money & insights",
    items: [
      { to: "/payments", label: "Payments", module: "payments", icon: Wallet },
      {
        to: "/expenses",
        label: "Expenses",
        module: "expenses",
        icon: Banknote,
      },
      { to: "/reports", label: "Reports", module: "reports", icon: BarChart3 },
    ],
  },
  {
    title: "Administration",
    items: [
      {
        to: "/settings",
        label: "Settings",
        module: "settings",
        icon: Settings,
      },
      {
        to: "/users",
        label: "Users & roles",
        module: "users",
        icon: ShieldCheck,
      },
      {
        to: "/distributors",
        label: "Distributor approvals",
        module: "users",
        icon: Users,
        adminOnly: true,
      },
    ],
  },
];
function Navigation({ close }: { close?: () => void }) {
  const can = useCan();
  const { user } = useAuth();
  const [loc] = useLocation();
  return (
    <div className="h-full bg-sidebar text-sidebar-foreground flex flex-col">
      <Link href="/dashboard" onClick={close}>
        <div className="flex items-center gap-3 px-5 py-5 border-b border-sidebar-border">
          <LogoMark size={35} />
          <div>
            <Wordmark light className="text-xl" />
            <p className="text-[9px] uppercase tracking-[.2em] text-[#C9C29F] mt-1">
              Edible oil ERP
            </p>
          </div>
        </div>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        {GROUPS.map(g => {
          const items = g.items.filter(
            i => can(i.module) && (!i.adminOnly || user?.role === "admin")
          );
          return items.length > 0 ? (
            <div key={g.title}>
              <p className="text-[9px] font-semibold uppercase tracking-[.17em] text-[#A9B185] px-3 mb-1.5">
                {g.title}
              </p>
              {items.map(i => {
                const active =
                  i.to === "/"
                    ? loc === "/"
                    : loc === i.to || loc.startsWith(i.to + "/");
                const Icon = i.icon;
                return (
                  <Link key={i.to} href={i.to} onClick={close}>
                    <div
                      className={cn(
                        "flex items-center gap-3 text-sm rounded-md px-3 py-2 border-l-[3px] border-transparent hover:bg-sidebar-accent/60 transition-colors",
                        active &&
                          "border-[#D69E2E] bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-[17px] text-[#B9B58F]",
                          active && "text-[#D69E2E]"
                        )}
                      />
                      {i.label}
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : null;
        })}
      </nav>
      <div className="text-[10px] text-[#B9B58F] border-t border-sidebar-border px-5 py-3">
        Every litre accounted for.
      </div>
    </div>
  );
}
function Alerts() {
  const [open, setOpen] = useState(false);
  const utils = trpc.useUtils();
  const [, nav] = useLocation();
  const count = trpc.notifications.unreadCount.useQuery(undefined, {
    refetchInterval: 60000,
  });
  const items = trpc.notifications.list.useQuery(undefined, { enabled: open });
  const mark = trpc.notifications.markRead.useMutation({
    onSuccess: () => {
      utils.notifications.unreadCount.invalidate();
      utils.notifications.list.invalidate();
    },
  });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label="View notifications"
        >
          <Bell className="size-5" />
          {(count.data ?? 0) > 0 && (
            <span className="absolute top-0 right-0 text-[9px] px-1 min-w-4 h-4 rounded-full bg-destructive text-white grid place-items-center">
              {count.data! > 99 ? "99+" : count.data}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(340px,calc(100vw-24px))] p-0"
      >
        <div className="flex items-center justify-between border-b p-3">
          <h3 className="font-display font-bold text-olive">Ledger alerts</h3>
          <button
            className="text-xs text-primary hover:underline"
            onClick={() => mark.mutate({})}
          >
            Mark all read
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto">
          {items.isLoading ? (
            <p className="p-4 text-sm text-muted-foreground">Loading alerts…</p>
          ) : items.error ? (
            <p className="p-4 text-sm text-destructive">
              Could not load alerts.
            </p>
          ) : (
            (items.data ?? []).slice(0, 12).map(n => (
              <button
                className={cn(
                  "block w-full text-left p-3 border-b hover:bg-muted/60",
                  !n.isRead && "bg-accent/50"
                )}
                key={n.id}
                onClick={() => {
                  mark.mutate({ id: n.id });
                  setOpen(false);
                  if (n.link) nav(n.link);
                }}
              >
                <span className="font-semibold text-sm">{n.title}</span>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {n.body}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {fmtDateTime(n.createdAt)}
                </p>
              </button>
            ))
          )}
          {items.data?.length === 0 && (
            <p className="p-5 text-sm text-center text-muted-foreground">
              You're all caught up.
            </p>
          )}
        </div>
        <Link href="/notifications" onClick={() => setOpen(false)}>
          <div className="text-center py-2 text-xs text-primary border-t">
            View all alerts
          </div>
        </Link>
      </PopoverContent>
    </Popover>
  );
}
export default function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const [mobile, setMobile] = useState(false);
  const [loc] = useLocation();
  const can = useCan();
  const utils = trpc.useUtils();
  const scanned = useRef(false);
  const scan = trpc.notifications.scan.useMutation();
  useEffect(() => {
    setMobile(false);
    window.scrollTo(0, 0);
  }, [loc]);
  useEffect(() => {
    if (!scanned.current && can("dashboard", "write")) {
      scanned.current = true;
      scan.mutate(undefined, {
        onSuccess: () => utils.notifications.unreadCount.invalidate(),
      });
    }
  }, []);
  const role = ROLES.find(r => r.value === user?.role)?.label ?? "Staff";
  const title =
    GROUPS.flatMap(g => g.items).find(i =>
      i.to === "/" ? loc === "/" : loc === i.to || loc.startsWith(i.to + "/")
    )?.label ?? "Ledger";
  return (
    <div className="app-shell min-h-screen lg:pl-64">
      <aside className="hidden lg:block fixed left-0 inset-y-0 w-64 z-30 no-print">
        <Navigation />
      </aside>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <SheetContent side="left" className="p-0 border-0 w-[280px] bg-sidebar">
          <SheetTitle className="sr-only">Ledger navigation</SheetTitle>
          <Navigation close={() => setMobile(false)} />
        </SheetContent>
      </Sheet>
      <header className="no-print app-header sticky top-0 z-20 h-14 border-b bg-background/95 backdrop-blur flex items-center gap-2 px-3 sm:px-6">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Open navigation"
          onClick={() => setMobile(true)}
        >
          <Menu className="size-5" />
        </Button>
        <div className="lg:hidden flex items-center gap-2">
          <LogoMark size={25} />
          <Wordmark className="text-base" />
        </div>
        <div className="hidden lg:flex text-xs text-muted-foreground gap-2 items-center">
          Oil Ledger
          <ChevronRight className="size-3" />
          <span className="text-foreground">{title}</span>
        </div>
        <div className="flex-1" />
        {can("dashboard", "read") && <Alerts />}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="px-2 gap-2">
              <span className="grid place-items-center size-8 rounded-full bg-olive text-olive-foreground font-semibold">
                {(user?.name ?? user?.email ?? "U").slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden sm:block text-left text-xs">
                <span className="block font-semibold max-w-36 truncate">
                  {user?.name ?? "Staff"}
                </span>
                <span className="text-muted-foreground">{role}</span>
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>
              {user?.name ?? "Staff"}
              <p className="text-xs font-normal text-muted-foreground">
                {role}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => logout()}>
              <LogOut className="size-4 mr-2" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <main className="app-main px-3 sm:px-6 lg:px-8 py-6 max-w-[1540px] mx-auto">
        {children}
      </main>
    </div>
  );
}
