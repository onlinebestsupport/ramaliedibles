import { FormEvent, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LogoMark } from "@/components/erp/kit";
import { StorefrontHeader } from "@/components/storefront/StorefrontChrome";
import { trpc } from "@/lib/trpc";
import { INDIAN_STATES } from "@shared/erp";
import { useAuth } from "@/_core/hooks/useAuth";

type Mode = "login" | "signup";
type Application = {
  name: string;
  email: string;
  password: string;
  passwordConfirm: string;
  businessName: string;
  phone: string;
  gstin: string;
  address: string;
  city: string;
  stateCode: string;
  pincode: string;
};

const initialApplication: Application = {
  name: "",
  email: "",
  password: "",
  passwordConfirm: "",
  businessName: "",
  phone: "",
  gstin: "",
  address: "",
  city: "",
  stateCode: "",
  pincode: "",
};

function friendlyError(error: unknown): string {
  const message = String(
    (error as { message?: string } | null)?.message ?? error ?? ""
  );
  const normalized = message.toLowerCase();
  if (normalized.includes("pending"))
    return "Your distributor application is still pending manufacturer review.";
  if (normalized.includes("rejected"))
    return "This distributor application was rejected. Please contact Ramali for assistance.";
  if (normalized.includes("invalid") || normalized.includes("password"))
    return "The email or password was not accepted. Please check your details and try again.";
  if (normalized.includes("duplicate") || normalized.includes("already"))
    return "That email is already associated with an application. Try signing in instead.";
  return message || "Something went wrong. Please try again.";
}

export function ClientAuth() {
  const [mode, setMode] = useState<Mode>("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [application, setApplication] =
    useState<Application>(initialApplication);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [, navigate] = useLocation();
  const { refresh } = useAuth();
  const distributors = (trpc as any).distributors;

  const login = trpc.auth.login.useMutation({
    onSuccess: async (response: { success?: boolean; error?: string }) => {
      if (response?.success) {
        await refresh();
        navigate("/portal");
      } else {
        setMessage(friendlyError(response?.error));
      }
    },
    onError: error => setMessage(friendlyError(error)),
  });
  const apply = distributors.submitApplication.useMutation({
    onSuccess: (response: {
      success?: boolean;
      status?: string;
      error?: string;
    }) => {
      if (response?.success && response.status === "pending")
        setSubmitted(true);
      else
        setMessage(
          friendlyError(
            response?.error || "Your application could not be submitted."
          )
        );
    },
    onError: (error: unknown) => setMessage(friendlyError(error)),
  });

  const passwordHint = useMemo(() => {
    if (!application.password)
      return "Use at least 8 characters with a letter and a number.";
    const valid =
      application.password.length >= 8 &&
      /[A-Za-z]/.test(application.password) &&
      /\d/.test(application.password);
    return valid
      ? "Strong password"
      : "Use at least 8 characters with a letter and a number.";
  }, [application.password]);

  const updateApplication = (key: keyof Application, value: string) =>
    setApplication(current => ({ ...current, [key]: value }));

  const submitLogin = (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    if (!loginEmail.trim() || !loginPassword)
      return setMessage("Enter your email and password to continue.");
    login.mutate({
      email: loginEmail.trim().toLowerCase(),
      password: loginPassword,
    });
  };

  const submitApplication = (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    const required = [
      application.name,
      application.email,
      application.password,
      application.passwordConfirm,
      application.businessName,
      application.phone,
      application.address,
      application.city,
      application.stateCode,
      application.pincode,
    ];
    if (required.some(value => !value.trim()))
      return setMessage(
        "Please complete all required fields before submitting."
      );
    if (
      application.password.length < 8 ||
      !/[A-Za-z]/.test(application.password) ||
      !/\d/.test(application.password)
    )
      return setMessage(
        "Choose a stronger password with at least 8 characters, a letter, and a number."
      );
    if (application.password !== application.passwordConfirm)
      return setMessage("Passwords do not match.");
    if (!/^\d{6}$/.test(application.pincode.trim()))
      return setMessage("Enter a valid 6-digit pincode.");
    if (!/^[6-9]\d{9}$/.test(application.phone.replace(/\D/g, "")))
      return setMessage("Enter a valid 10-digit mobile number.");
    apply.mutate({
      name: application.name.trim(),
      email: application.email.trim().toLowerCase(),
      password: application.password,
      businessName: application.businessName.trim(),
      phone: application.phone.trim(),
      gstin: application.gstin.trim() || undefined,
      address: application.address.trim(),
      city: application.city.trim(),
      stateCode: application.stateCode,
      pincode: application.pincode.trim(),
    });
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#fffdf7]">
        <StorefrontHeader />
        <main className="mx-auto grid min-h-[calc(100vh-74px)] max-w-xl place-items-center px-5 py-12">
          <div className="w-full rounded-[2rem] border border-[#ded7c7] bg-white p-8 text-center shadow-[0_18px_50px_rgba(82,96,59,0.08)] sm:p-12">
            <div className="mx-auto grid size-16 place-items-center rounded-full bg-[#edf2e5] text-[#52603b]">
              <Clock3 className="size-8" />
            </div>
            <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.2em] text-[#9a7a3a]">
              Application received
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold text-[#465335]">
              You’re in the review queue.
            </h1>
            <p className="mt-4 text-sm leading-6 text-[#70695d]">
              Ramali will review your distributor details before enabling
              wholesale ordering. There is no automatic login until your
              application is approved.
            </p>
            <div className="mt-7 rounded-2xl bg-[#f5f1e7] p-4 text-left text-sm text-[#5d6545]">
              <p className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#9a7a3a]" />{" "}
                We saved your application securely.
              </p>
              <p className="mt-2 flex gap-2">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#9a7a3a]" />{" "}
                You’ll be able to sign in and order after approval.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/store">
                <Button variant="outline" className="rounded-full">
                  Return to catalogue
                </Button>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setMode("login");
                }}
                className="rounded-full px-5 text-sm font-bold text-[#52603b] underline underline-offset-4"
              >
                Go to sign in
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fffdf7]">
      <StorefrontHeader />
      <main className="mx-auto grid max-w-7xl gap-12 px-5 py-10 sm:px-8 lg:grid-cols-[.82fr_1.18fr] lg:items-start lg:py-16">
        <section className="lg:sticky lg:top-28">
          <Link
            href="/store"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#7c7466] hover:text-[#52603b]"
          >
            <ArrowLeft className="size-4" /> Back to catalogue
          </Link>
          <div className="mt-10 flex items-center gap-3">
            <LogoMark size={42} className="text-[#52603b]" />
            <div>
              <p className="font-display text-xl font-bold text-[#465335]">
                Ramali Edibles
              </p>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a7a3a]">
                Distributor desk
              </p>
            </div>
          </div>
          <p className="mt-10 text-[11px] font-bold uppercase tracking-[0.22em] text-[#9a7a3a]">
            A better way to buy in bulk
          </p>
          <h1 className="mt-3 max-w-lg font-display text-4xl font-bold leading-tight text-[#465335] sm:text-5xl">
            A direct line to the oils you trust.
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-[#746d61]">
            Approved Ramali distributors can view released quantities, build a
            wholesale basket, and send orders directly to the manufacturer for
            fulfilment.
          </p>
          <div className="mt-8 grid max-w-md gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-[#f1ece0] p-4">
              <LockKeyhole className="size-5 text-[#9a7a3a]" />
              <p className="mt-3 text-sm font-bold text-[#52603b]">
                Private access
              </p>
              <p className="mt-1 text-xs leading-5 text-[#7d7568]">
                Every account is reviewed before ordering.
              </p>
            </div>
            <div className="rounded-2xl bg-[#f1ece0] p-4">
              <ShieldCheck className="size-5 text-[#9a7a3a]" />
              <p className="mt-3 text-sm font-bold text-[#52603b]">
                Clear stock
              </p>
              <p className="mt-1 text-xs leading-5 text-[#7d7568]">
                Only manufacturer-released quantities are shown.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-[2rem] border border-[#ded7c7] bg-white p-5 shadow-[0_18px_55px_rgba(82,96,59,0.08)] sm:p-8">
          <div className="flex rounded-full bg-[#f3efe6] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setMessage("");
              }}
              className={`flex-1 rounded-full px-4 py-2.5 text-sm font-bold transition ${mode === "login" ? "bg-[#52603b] text-white shadow" : "text-[#776f61]"}`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setMessage("");
              }}
              className={`flex-1 rounded-full px-4 py-2.5 text-sm font-bold transition ${mode === "signup" ? "bg-[#52603b] text-white shadow" : "text-[#776f61]"}`}
            >
              Apply for access
            </button>
          </div>
          {mode === "login" ? (
            <form className="mt-8 space-y-5" onSubmit={submitLogin}>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9a7a3a]">
                  Welcome back
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-[#465335]">
                  Sign in to your distributor desk
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#7c7468]">
                  Approved accounts can review stock and place wholesale orders.
                </p>
              </div>
              <label className="block text-sm font-semibold text-[#52603b]">
                Email
                <Input
                  type="email"
                  value={loginEmail}
                  onChange={event => setLoginEmail(event.target.value)}
                  className="mt-1.5 h-11 rounded-xl"
                  autoComplete="email"
                  required
                />
              </label>
              <label className="block text-sm font-semibold text-[#52603b]">
                Password
                <div className="relative mt-1.5">
                  <Input
                    type={showPassword ? "text" : "password"}
                    value={loginPassword}
                    onChange={event => setLoginPassword(event.target.value)}
                    className="h-11 rounded-xl pr-11"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(value => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#827a6b]"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </label>
              {message && (
                <p className="rounded-xl bg-[#fff2ee] px-3 py-2.5 text-sm leading-5 text-[#a15242]">
                  {message}
                </p>
              )}
              <Button
                type="submit"
                className="h-11 w-full rounded-xl bg-[#52603b] text-white hover:bg-[#465335]"
                disabled={login.isPending}
              >
                {login.isPending ? "Checking access…" : "Sign in securely"}
                <ArrowRight className="size-4" />
              </Button>
              <p className="text-center text-xs leading-5 text-[#8a8275]">
                Pending or rejected applications cannot sign in until their
                status changes.
              </p>
            </form>
          ) : (
            <form className="mt-8 space-y-5" onSubmit={submitApplication}>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9a7a3a]">
                  Distributor application
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-[#465335]">
                  Tell us about your business
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#7c7468]">
                  All fields marked with an asterisk are required. Ramali
                  reviews every application before approval.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-[#52603b]">
                  Your name *
                  <Input
                    value={application.name}
                    onChange={event =>
                      updateApplication("name", event.target.value)
                    }
                    className="mt-1.5 h-11 rounded-xl"
                    autoComplete="name"
                  />
                </label>
                <label className="block text-sm font-semibold text-[#52603b]">
                  Business name *
                  <Input
                    value={application.businessName}
                    onChange={event =>
                      updateApplication("businessName", event.target.value)
                    }
                    className="mt-1.5 h-11 rounded-xl"
                    autoComplete="organization"
                  />
                </label>
                <label className="block text-sm font-semibold text-[#52603b]">
                  Email *
                  <Input
                    type="email"
                    value={application.email}
                    onChange={event =>
                      updateApplication("email", event.target.value)
                    }
                    className="mt-1.5 h-11 rounded-xl"
                    autoComplete="email"
                  />
                </label>
                <label className="block text-sm font-semibold text-[#52603b]">
                  Phone *
                  <Input
                    value={application.phone}
                    onChange={event =>
                      updateApplication("phone", event.target.value)
                    }
                    className="mt-1.5 h-11 rounded-xl"
                    autoComplete="tel"
                    inputMode="tel"
                  />
                </label>
                <label className="block text-sm font-semibold text-[#52603b]">
                  Password *
                  <Input
                    type="password"
                    value={application.password}
                    onChange={event =>
                      updateApplication("password", event.target.value)
                    }
                    className="mt-1.5 h-11 rounded-xl"
                    autoComplete="new-password"
                  />
                  <span
                    className={`mt-1 block text-[11px] font-normal ${application.password && passwordHint === "Strong password" ? "text-[#58713d]" : "text-[#8a8275]"}`}
                  >
                    {passwordHint}
                  </span>
                </label>
                <label className="block text-sm font-semibold text-[#52603b]">
                  Confirm password *
                  <Input
                    type="password"
                    value={application.passwordConfirm}
                    onChange={event =>
                      updateApplication("passwordConfirm", event.target.value)
                    }
                    className="mt-1.5 h-11 rounded-xl"
                    autoComplete="new-password"
                  />
                </label>
              </div>
              <label className="block text-sm font-semibold text-[#52603b]">
                GSTIN{" "}
                <span className="font-normal text-[#8a8275]">(optional)</span>
                <Input
                  value={application.gstin}
                  onChange={event =>
                    updateApplication("gstin", event.target.value.toUpperCase())
                  }
                  className="mt-1.5 h-11 rounded-xl"
                  autoComplete="off"
                />
              </label>
              <label className="block text-sm font-semibold text-[#52603b]">
                Business address *
                <textarea
                  value={application.address}
                  onChange={event =>
                    updateApplication("address", event.target.value)
                  }
                  rows={3}
                  className="mt-1.5 w-full resize-none rounded-xl border border-[#dcd5c6] bg-white px-3 py-2.5 text-sm outline-none transition focus:border-[#9a7a3a] focus:ring-2 focus:ring-[#9a7a3a]/20"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-sm font-semibold text-[#52603b]">
                  City *
                  <Input
                    value={application.city}
                    onChange={event =>
                      updateApplication("city", event.target.value)
                    }
                    className="mt-1.5 h-11 rounded-xl"
                    autoComplete="address-level2"
                  />
                </label>
                <label className="block text-sm font-semibold text-[#52603b]">
                  State *
                  <select
                    value={application.stateCode}
                    onChange={event =>
                      updateApplication("stateCode", event.target.value)
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#dcd5c6] bg-white px-3 text-sm outline-none focus:border-[#9a7a3a]"
                    required
                  >
                    <option value="">Select state</option>
                    {INDIAN_STATES.map(state => (
                      <option key={state.code} value={state.code}>
                        {state.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-semibold text-[#52603b]">
                  Pincode *
                  <Input
                    value={application.pincode}
                    onChange={event =>
                      updateApplication(
                        "pincode",
                        event.target.value.replace(/\D/g, "").slice(0, 6)
                      )
                    }
                    className="mt-1.5 h-11 rounded-xl"
                    inputMode="numeric"
                    autoComplete="postal-code"
                  />
                </label>
              </div>
              {message && (
                <p className="rounded-xl bg-[#fff2ee] px-3 py-2.5 text-sm leading-5 text-[#a15242]">
                  {message}
                </p>
              )}
              <Button
                type="submit"
                className="h-11 w-full rounded-xl bg-[#52603b] text-white hover:bg-[#465335]"
                disabled={apply.isPending}
              >
                {apply.isPending
                  ? "Submitting application…"
                  : "Submit for review"}
                <ArrowRight className="size-4" />
              </Button>
              <p className="text-center text-xs leading-5 text-[#8a8275]">
                By applying, you agree that Ramali may contact you about your
                distributor account.
              </p>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
