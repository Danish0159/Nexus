"use client";

import Link from "next/link";
import { useState } from "react";
import { useRegisterMutation } from "../../lib/auth-queries";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const register = useRegisterMutation();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    register.mutate({ email, password, name, orgName });
  }

  const error =
    register.error instanceof Error
      ? register.error.message
      : register.isError
        ? "Registration failed"
        : null;

  return (
    <main>
      <h1>Register</h1>
      <p>Creates your user and a new org (you become owner).</p>

      <form className="form" onSubmit={onSubmit}>
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Organization name
          <input value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
        </label>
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
          Password (min 8 chars)
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        {error ? <p className="status-error">{error}</p> : null}
        <button type="submit" disabled={register.isPending}>
          {register.isPending ? "Creating…" : "Create account"}
        </button>
      </form>

      <p>
        Already have an account? <Link href="/login">Log in</Link> · <Link href="/">Home</Link>
      </p>
    </main>
  );
}
