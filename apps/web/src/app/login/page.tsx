"use client";

import Link from "next/link";
import { useState } from "react";
import { useLoginMutation } from "../../lib/auth-queries";

export default function LoginPage() {
  const [email, setEmail] = useState("member@acme.test");
  const [password, setPassword] = useState("password123");
  const login = useLoginMutation();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    login.mutate({ email, password });
  }

  const error =
    login.error instanceof Error ? login.error.message : login.isError ? "Login failed" : null;

  return (
    <main>
      <h1>Log in</h1>
      <p>Use a seed user (password <code>password123</code>) or your own account.</p>

      <form className="form" onSubmit={onSubmit}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </label>
        {error ? <p className="status-error">{error}</p> : null}
        <button type="submit" disabled={login.isPending}>
          {login.isPending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p>
        No account? <Link href="/register">Register</Link> · <Link href="/">Home</Link>
      </p>
    </main>
  );
}
