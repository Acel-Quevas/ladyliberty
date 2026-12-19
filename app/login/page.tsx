
"use client";

import { createClient } from "../supabase-client";
import { useState } from "react";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function signInWithGoogle() {
    setLoading(true);
    setError("");

    const supabase = createClient();

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#100b19] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-purple-900/50 bg-[#1b1228] p-8 text-center shadow-2xl">
        <div className="mb-5 text-5xl text-purple-300">⚜</div>

        <h1 className="text-3xl font-bold tracking-wide text-white">
          LADYLIBERTY
        </h1>

        <p className="mt-3 text-sm text-purple-200/70">
          Your personal space to read, write, learn, and grow.
        </p>

        <div className="my-8 h-px bg-purple-900/60" />

        <h2 className="text-xl font-semibold text-white">
          Welcome back
        </h2>

        <p className="mt-2 text-sm text-purple-200/60">
          Sign in to continue to your workspace.
        </p>

        <button
          onClick={signInWithGoogle}
          disabled={loading}
          className="mt-8 flex w-full items-center justify-center gap-3 rounded-xl bg-white px-5 py-4 font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-60"
        >
          {loading ? "Connecting..." : "Continue with Google"}
        </button>

        {error && (
          <p className="mt-4 text-sm text-red-400">{error}</p>
        )}

        <p className="mt-8 text-xs text-purple-200/40">
          By continuing, you agree to use LADYLIBERTY responsibly.
        </p>
      </div>
    </main>
  );
}
