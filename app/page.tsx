
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { createClient } from "./supabase-client";
import NotesWorkspace from "./notes-workspace";
import StoriesWorkspace from "./stories-workspace";
import ProductivityWorkspace from "./productivity-workspace";
import OnlineLibrarySearch from "./online-library-search";

const navigation = [
  { name: "Dashboard", icon: "⌂" },
  { name: "My Notes", icon: "▤" },
  { name: "Calendar", icon: "▦" },
  { name: "My Planner", icon: "☷" },
  { name: "My Library", icon: "▧" },
  { name: "Community", icon: "♧" },
  { name: "My Journal", icon: "✎" },
];

export default function Home() {
  const router = useRouter();
  const [activePage, setActivePage] = useState("Dashboard");
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    async function checkUser() {
      const { data, error } = await supabase.auth.getUser();

      if (!mounted) return;

      if (error || !data.user) {
        setUser(null);
        setCheckingAuth(false);
        router.replace("/login");
        return;
      }

      setUser(data.user);
      setCheckingAuth(false);
    }

    checkUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      if (event === "SIGNED_OUT" || !session) {
        setUser(null);
        setCheckingAuth(false);
        router.replace("/login");
      } else if (session.user) {
        setUser(session.user);
        setCheckingAuth(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [router]);

  async function handleLogout() {
    setLoggingOut(true);

    const supabase = createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      setLoggingOut(false);
      return;
    }

    setUser(null);
    router.replace("/login");
  }

  if (checkingAuth || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#100b17] text-purple-200">
        <div className="text-center">
          <div className="mb-4 text-4xl text-purple-400">⚜</div>
          <p className="text-sm">
            Preparing your LADYLIBERTY workspace...
          </p>
        </div>
      </main>
    );
  }

  const metadata = user.user_metadata ?? {};

  const displayName =
    metadata.full_name ||
    metadata.name ||
    user.email?.split("@")[0] ||
    "User";

  const avatar = metadata.avatar_url || metadata.picture || "";

  function goToDashboard() {
    setActivePage("Dashboard");
  }

  const backButton = (
    <button
      onClick={goToDashboard}
      className="m-4 rounded-xl border border-purple-900/60 bg-[#21152d] px-4 py-2 text-sm text-purple-200 hover:bg-purple-900/50"
    >
      ← Back to Dashboard
    </button>
  );

  if (activePage === "My Notes") {
    return (
      <div className="min-h-screen bg-[#100b17]">
        {backButton}
        <NotesWorkspace key={user.id} />
      </div>
    );
  }

  if (activePage === "My Library") {
    return (
      <div className="min-h-screen bg-[#100b17]">
        {backButton}
        <OnlineLibrarySearch />
      </div>
    );
  }

  if (activePage === "Community") {
    return (
      <div className="min-h-screen bg-[#100b17]">
        {backButton}
        <StoriesWorkspace />
      </div>
    );
  }

  if (
    activePage === "Calendar" ||
    activePage === "My Planner" ||
    activePage === "My Journal"
  ) {
    return (
      <div className="min-h-screen bg-[#100b17]">
        {backButton}
        <ProductivityWorkspace initialPage={activePage} />
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-[#100b17] text-white">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-purple-900/40 bg-[#150f1d] p-6 md:flex md:flex-col">
          <div className="mb-10">
            <h1 className="text-2xl font-bold tracking-[0.18em] text-purple-300">
              LADYLIBERTY
            </h1>
            <p className="mt-2 text-xs tracking-widest text-purple-200/40">
              YOUR SPACE. YOUR STORY.
            </p>
          </div>

          <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.25em] text-purple-300/40">
            Workspace
          </p>

          <nav className="flex flex-col gap-2">
            {navigation.map((item) => (
              <button
                key={item.name}
                onClick={() => setActivePage(item.name)}
                className={`flex items-center gap-4 rounded-xl px-4 py-3 text-left text-sm transition ${
                  activePage === item.name
                    ? "bg-purple-700/30 text-purple-200"
                    : "text-purple-100/60 hover:bg-purple-900/30 hover:text-white"
                }`}
              >
                <span className="w-5 text-lg">{item.icon}</span>
                {item.name}
              </button>
            ))}
          </nav>

          <div className="mt-auto rounded-2xl border border-purple-900/50 bg-[#21152d] p-4">
            <p className="text-sm font-semibold text-purple-200">
              Your personal space
            </p>
            <p className="mt-2 text-xs leading-5 text-purple-200/50">
              Organize your thoughts, plan your days, and discover new stories.
            </p>
          </div>
        </aside>

        <section className="min-w-0 flex-1 pb-20 md:pb-0">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-purple-900/40 px-5 py-5 sm:px-8">
            <div>
              <p className="text-xs text-purple-300/50">
                LADYLIBERTY / WORKSPACE
              </p>
              <h2 className="mt-1 text-xl font-semibold">
                Welcome, {displayName}.
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-3 rounded-2xl border border-purple-800/60 bg-[#21152d] p-3">
                {avatar ? (
                  <img
                    src={avatar}
                    alt="Profile"
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-700 text-sm font-bold">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-purple-100">
                    {displayName}
                  </p>
                  <p className="max-w-40 truncate text-[10px] text-purple-200/50">
                    {user.email}
                  </p>
                  <p className="mt-1 max-w-48 break-all text-[9px] text-purple-300/70">
                    Supabase ID: {user.id}
                  </p>
                </div>
              </div>

              <button
                onClick={handleLogout}
                disabled={loggingOut}
                className="rounded-full border border-purple-800/60 px-4 py-2 text-xs text-purple-200 transition hover:bg-purple-900/50 disabled:opacity-50"
              >
                {loggingOut ? "Signing out..." : "Logout"}
              </button>
            </div>
          </header>

          <div className="p-5 sm:p-8">
            <div className="mb-8 overflow-hidden rounded-3xl border border-purple-800/40 bg-gradient-to-br from-[#38204e] via-[#241633] to-[#17101f] p-7 sm:p-10">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-purple-300">
                A space made for you
              </p>

              <h1 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight sm:text-5xl">
                Think. Create.
                <br />
                Organize. Discover.
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-6 text-purple-100/60">
                Keep your notes organized, manage your schedule, write your
                stories, and discover books all in one place.
              </p>

              <button
                onClick={() => setActivePage("My Notes")}
                className="mt-7 rounded-xl bg-purple-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-400"
              >
                Open My Workspace →
              </button>
            </div>

            <div className="mb-8">
              <h2 className="text-lg font-semibold">Your Workspace</h2>
              <p className="mt-1 text-sm text-purple-200/50">
                Choose a space to get started.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[
                {
                  name: "My Notes",
                  description: "Write, organize, and manage your notes.",
                  icon: "▤",
                },
                {
                  name: "Calendar",
                  description: "Keep track of dates and schedules.",
                  icon: "▦",
                },
                {
                  name: "My Planner",
                  description: "Manage tasks, priorities, and deadlines.",
                  icon: "☷",
                },
                {
                  name: "My Library",
                  description: "Search books and discover new reads online.",
                  icon: "▧",
                },
                {
                  name: "Community",
                  description: "Explore stories and share your writing.",
                  icon: "♧",
                },
                {
                  name: "My Journal",
                  description: "Keep your personal thoughts and memories.",
                  icon: "✎",
                },
              ].map((item) => (
                <button
                  key={item.name}
                  onClick={() => setActivePage(item.name)}
                  className="group rounded-2xl border border-purple-900/50 bg-[#191220] p-6 text-left transition hover:-translate-y-1 hover:border-purple-500/70 hover:bg-[#21152d]"
                >
                  <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-purple-700/20 text-2xl text-purple-300 transition group-hover:bg-purple-600/30">
                    {item.icon}
                  </div>

                  <h3 className="font-semibold text-white">
                    {item.name}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-purple-200/50">
                    {item.description}
                  </p>

                  <p className="mt-5 text-xs font-semibold text-purple-400">
                    Open workspace →
                  </p>
                </button>
              ))}
            </div>

            <div className="mt-10 rounded-2xl border border-purple-900/40 bg-[#191220] p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-purple-400">
                LADYLIBERTY
              </p>
              <h3 className="mt-3 text-lg font-semibold">
                Make room for everything that matters.
              </h3>
              <p className="mt-2 text-sm leading-6 text-purple-200/50">
                A place for learning, creativity, productivity, and personal
                growth.
              </p>
            </div>
          </div>
        </section>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-50 flex justify-around border-t border-purple-900/50 bg-[#150f1d]/95 px-1 py-3 backdrop-blur md:hidden">
        {navigation.map((item) => (
          <button
            key={item.name}
            onClick={() => setActivePage(item.name)}
            className={`flex min-w-0 flex-col items-center gap-1 px-1 text-[9px] ${
              activePage === item.name
                ? "text-purple-300"
                : "text-purple-200/50"
            }`}
          >
            <span className="text-lg">{item.icon}</span>
            <span className="max-w-14 truncate">{item.name}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}
