import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LogoMark, Wordmark } from "@/components/erp/kit";
import { Package, Receipt, Truck, BarChart3 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Link } from "wouter";

export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const { refresh } = useAuth();

  const login = trpc.auth.login.useMutation({
    onSuccess: async (res: any) => {
      if (res?.success) {
        await refresh();
      } else {
        setError(res?.error || "Invalid email or password");
      }
    },
    onError: () => setError("Login failed. Please try again."),
  });

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <div className="hidden lg:flex bg-olive text-olive-foreground p-12 flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              "repeating-linear-gradient(to bottom,transparent 0,transparent 39px,#D69E2E 39px,#D69E2E 40px)",
          }}
        />
        <div className="relative flex items-center gap-3">
          <LogoMark size={44} />
          <Wordmark light className="text-3xl" />
        </div>
        <div className="relative">
          <p className="uppercase tracking-[.2em] text-xs text-[#D69E2E] mb-5">
            The edible oil company ledger
          </p>
          <h1 className="font-display text-4xl font-bold leading-tight">
            Every litre pressed.
            <br /> Every rupee accounted for.
          </h1>
          <p className="text-[#D8D2B5] mt-5 max-w-md">
            Purchase, pack, sell and dispatch—with stock and accounts in one
            place.
          </p>
          <div className="grid gap-5 mt-8">
            {[
              [Package, "Litres, kilograms and bottles"],
              [Receipt, "State-wise GST billing"],
              [Truck, "Distributor dispatch and delivery"],
              [BarChart3, "Stock value, balances and profit"],
            ].map(([Icon, label]) => {
              const I = Icon as typeof Package;
              return (
                <div
                  key={String(label)}
                  className="flex gap-3 text-sm items-center"
                >
                  <I className="size-5 text-[#D69E2E]" />
                  {String(label)}
                </div>
              );
            })}
          </div>
        </div>
        <p className="relative text-xs text-[#BDB794]">
          Gingelly · Coconut · Groundnut · and more
        </p>
      </div>
      <div className="min-h-screen lg:min-h-0 flex items-center justify-center p-7">
        <div className="max-w-sm w-full">
          <div className="flex items-center gap-3 mb-10 lg:hidden">
            <LogoMark size={42} />
            <Wordmark className="text-2xl" />
          </div>
          <p className="text-xs uppercase tracking-wider text-primary font-semibold">
            Oil Ledger
          </p>
          <h2 className="font-display text-2xl text-olive font-bold mt-2">
            Admin Login
          </h2>
          <p className="mt-4 text-sm text-muted-foreground">
            Manufacturer access to your company ledger. The admin manages staff
            accounts and assigns Accounts, Stores or Sales controls.
          </p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Authorized staff can also sign in here using the credentials
            provided by the admin. Access is limited to their assigned role.
          </p>

          <form
            className="mt-7 space-y-4"
            onSubmit={e => {
              e.preventDefault();
              setError("");
              login.mutate({ email, password });
            }}
          >
            <Input
              type="email"
              placeholder="Email"
              aria-label="Email"
              autoComplete="username"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
            <Input
              type="password"
              placeholder="Password"
              aria-label="Password"
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button
              type="submit"
              className="w-full h-11"
              disabled={login.isPending}
            >
              {login.isPending ? "Signing in..." : "Admin Login"}
            </Button>
          </form>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
            <Link href="/store" className="text-primary hover:underline">
              Back to oils
            </Link>
            <Link href="/client-auth" className="text-primary hover:underline">
              Distributor login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AwaitingAccess() {
  const { user, logout, refresh } = useAuth();
  return (
    <div className="min-h-screen grid place-items-center p-6">
      <div className="ledger-card p-8 text-center max-w-md">
        <LogoMark size={48} className="mx-auto" />
        <h1 className="font-display text-2xl font-bold text-olive mt-5">
          Waiting for staff access
        </h1>
        <p className="text-sm text-muted-foreground mt-4">
          {user?.name ?? user?.email ?? "Your account"} is signed in, but has no
          ERP role yet. Ask your Admin to assign Accounts, Stores or Sales
          access, then refresh.
        </p>
        <div className="flex gap-2 justify-center mt-6">
          <Button onClick={() => refresh()}>Refresh access</Button>
          <Button variant="outline" onClick={() => logout()}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}
