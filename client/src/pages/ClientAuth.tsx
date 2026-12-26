import { useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ClientAuth() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [, navigate] = useLocation();
  const { refresh } = useAuth();

  const login = trpc.auth.login.useMutation({
    onSuccess: async (r: any) => {
      if (r?.success) {
        await refresh();
        navigate("/portal");
      } else {
        setError(r?.error || "Login failed");
      }
    },
  });

  const register = trpc.auth.register.useMutation({
    onSuccess: (r: any) => {
      if (r?.success) {
        setMode("login");
        setError("Account created. Please sign in.");
      } else {
        setError(r?.error || "Signup failed");
      }
    },
  });

  return (
    <div className="max-w-sm mx-auto mt-20 p-6 space-y-4">
      <h1 className="text-2xl font-bold text-olive">
        {mode === "login" ? "Client Sign In" : "Client Sign Up"}
      </h1>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          if (mode === "login") login.mutate({ email, password });
          else register.mutate({ email, password, name });
        }}
      >
        {mode === "signup" && (
          <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        )}
        <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" className="w-full">
          {mode === "login" ? "Sign In" : "Create Account"}
        </Button>
      </form>
      <button className="text-sm underline" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
        {mode === "login" ? "New client? Sign up" : "Already registered? Sign in"}
      </button>
    </div>
  );
}
