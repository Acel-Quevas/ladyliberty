
"use client";

import { useEffect, useState } from "react";
import { createClient } from "./supabase-client";

type Task = {
  id: string;
  title: string;
  date: string;
  priority: string;
  completed: boolean;
};

type JournalEntry = {
  id: string;
  title: string;
  date: string;
  content: string;
  photo_paths: string[];
};

type Props = {
  initialPage: string;
};

const todayString = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function ProductivityWorkspace({ initialPage }: Props) {
  const supabase = createClient();

  const [page, setPage] = useState(initialPage);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [month, setMonth] = useState(new Date().getMonth());
  const [year, setYear] = useState(new Date().getFullYear());

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDate, setTaskDate] = useState("");
  const [priority, setPriority] = useState("Normal");

  const [journalTitle, setJournalTitle] = useState("");
  const [journalContent, setJournalContent] = useState("");
  const [editingEntry, setEditingEntry] = useState<string | null>(null);

  const [selectedPhotos, setSelectedPhotos] = useState<File[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string[]>>({});
  const [loadingAction, setLoadingAction] = useState(false);
  const [message, setMessage] = useState("");

  // Load cloud data and migrate old local data if cloud tables are empty.
  useEffect(() => {
    let active = true;

    const loadWorkspace = async () => {
      const currentDate = todayString();

      setToday(currentDate);
      setSelectedDate(currentDate);
      setTaskDate(currentDate);

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError) throw userError;
        if (!user) throw new Error("Please sign in again to access your workspace.");

        const [taskResult, journalResult] = await Promise.all([
          supabase.from("tasks").select("*").order("due_date", { ascending: true }),
          supabase.from("journal_entries").select("*").order("entry_date", { ascending: false }),
        ]);

        if (taskResult.error) throw taskResult.error;
        if (journalResult.error) throw journalResult.error;

        let cloudTasks = taskResult.data || [];
        let cloudEntries = journalResult.data || [];

        // Migrate old tasks only when the cloud task table is empty.
        if (cloudTasks.length === 0) {
          try {
            const oldTasks = JSON.parse(
              localStorage.getItem("ladyliberty-tasks") || "[]"
            ) as Task[];

            if (oldTasks.length > 0) {
              const { error } = await supabase.from("tasks").insert(
                oldTasks.map((task) => ({
                  user_id: user.id,
                  title: task.title,
                  due_date: task.date,
                  priority: task.priority,
                  completed: task.completed,
                }))
              );

              if (error) throw error;

              localStorage.removeItem("ladyliberty-tasks");

              const { data, error: reloadError } = await supabase
                .from("tasks")
                .select("*")
                .order("due_date", { ascending: true });

              if (reloadError) throw reloadError;
              cloudTasks = data || [];
            }
          } catch (migrationError) {
            console.error("Task migration:", migrationError);
          }
        }

        // Migrate old journal entries only when the cloud journal is empty.
        if (cloudEntries.length === 0) {
          try {
            const oldEntries = JSON.parse(
              localStorage.getItem("ladyliberty-journal") || "[]"
            ) as JournalEntry[];

            if (oldEntries.length > 0) {
              const { error } = await supabase.from("journal_entries").insert(
                oldEntries.map((entry) => ({
                  user_id: user.id,
                  title: entry.title,
                  content: entry.content,
                  entry_date: entry.date,
                  photo_paths: [],
                }))
              );

              if (error) throw error;

              localStorage.removeItem("ladyliberty-journal");

              const { data, error: reloadError } = await supabase
                .from("journal_entries")
                .select("*")
                .order("entry_date", { ascending: false });

              if (reloadError) throw reloadError;
              cloudEntries = data || [];
            }
          } catch (migrationError) {
            console.error("Journal migration:", migrationError);
          }
        }

        if (!active) return;

        setTasks(
          cloudTasks.map((task) => ({
            id: task.id,
            title: task.title,
            date: task.due_date,
            priority: task.priority,
            completed: task.completed,
          }))
        );

        const mappedEntries: JournalEntry[] = cloudEntries.map((entry) => ({
          id: entry.id,
          title: entry.title,
          date: entry.entry_date,
          content: entry.content,
          photo_paths: entry.photo_paths || [],
        }));

        setEntries(mappedEntries);

        // Generate temporary private viewing links for saved photos.
        const urls: Record<string, string[]> = {};

        for (const entry of mappedEntries) {
          if (entry.photo_paths.length > 0) {
            const results = await Promise.all(
              entry.photo_paths.map((path) =>
                supabase.storage
                  .from("journal-photos")
                  .createSignedUrl(path, 3600)
              )
            );

            urls[entry.id] = results
              .map((result) => result.data?.signedUrl)
              .filter((url): url is string => Boolean(url));
          }
        }

        if (active) setPhotoUrls(urls);
      } catch (error) {
        console.error("Workspace loading error:", error);
        if (active) {
          setMessage(
            error instanceof Error
              ? error.message
              : "Unable to load your workspace."
          );
        }
      } finally {
        if (active) setLoaded(true);
      }
    };

    loadWorkspace();

    return () => {
      active = false;
    };
  }, []);

  // Add a task to Supabase.
  const addTask = async () => {
    if (!taskTitle.trim() || !taskDate || loadingAction) return;

    setLoadingAction(true);
    setMessage("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error("Please sign in again.");

      const { data, error } = await supabase
        .from("tasks")
        .insert({
          user_id: user.id,
          title: taskTitle.trim(),
          due_date: taskDate,
          priority,
          completed: false,
        })
        .select()
        .single();

      if (error) throw error;

      setTasks((previous) => [
        ...previous,
        {
          id: data.id,
          title: data.title,
          date: data.due_date,
          priority: data.priority,
          completed: data.completed,
        },
      ]);

      setTaskTitle("");
      setPriority("Normal");
      setMessage("Task saved successfully.");
    } catch (error) {
      console.error(error);
      setMessage(error instanceof Error ? error.message : "Unable to save task.");
    } finally {
      setLoadingAction(false);
    }
  };

  // Update task completion in Supabase.
  const toggleTask = async (id: string) => {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;

    setMessage("");

    const { error } = await supabase
      .from("tasks")
      .update({ completed: !task.completed })
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setTasks((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    );
  };

  // Delete task from Supabase.
  const deleteTask = async (id: string) => {
    setMessage("");

    const { error } = await supabase.from("tasks").delete().eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setTasks((previous) => previous.filter((task) => task.id !== id));
  };

  // Upload selected photos to the private journal bucket.
  const uploadJournalPhotos = async (
    entryId: string,
    userId: string,
    files: File[]
  ) => {
    const uploadedPaths: string[] = [];

    for (const file of files) {
      const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${userId}/${entryId}/${crypto.randomUUID()}.${extension}`;

      const { error } = await supabase.storage
        .from("journal-photos")
        .upload(path, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type,
        });

      if (error) throw error;

      uploadedPaths.push(path);
    }

    return uploadedPaths;
  };

  // Save a new journal entry or update an existing one.
  const saveJournalEntry = async () => {
    if (!journalTitle.trim() || !journalContent.trim() || loadingAction) return;

    setLoadingAction(true);
    setMessage("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error("Please sign in again.");

      let entryId = editingEntry;
      let existingPaths: string[] = [];

      if (editingEntry) {
        const currentEntry = entries.find((entry) => entry.id === editingEntry);
        if (!currentEntry) throw new Error("Journal entry not found.");

        existingPaths = currentEntry.photo_paths;

        const { error } = await supabase
          .from("journal_entries")
          .update({
            title: journalTitle.trim(),
            content: journalContent.trim(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingEntry);

        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("journal_entries")
          .insert({
            user_id: user.id,
            title: journalTitle.trim(),
            content: journalContent.trim(),
            entry_date: today || todayString(),
            photo_paths: [],
          })
          .select()
          .single();

        if (error) throw error;
        entryId = data.id;
      }

      if (!entryId) throw new Error("Unable to identify journal entry.");

      const uploadedPaths = await uploadJournalPhotos(
        entryId,
        user.id,
        selectedPhotos
      );

      const allPaths = [...existingPaths, ...uploadedPaths];

      if (uploadedPaths.length > 0) {
        const { error } = await supabase
          .from("journal_entries")
          .update({ photo_paths: allPaths })
          .eq("id", entryId);

        if (error) throw error;
      }

      const signedResults = await Promise.all(
        allPaths.map((path) =>
          supabase.storage.from("journal-photos").createSignedUrl(path, 3600)
        )
      );

      setPhotoUrls((previous) => ({
        ...previous,
        [entryId]: signedResults
          .map((result) => result.data?.signedUrl)
          .filter((url): url is string => Boolean(url)),
      }));

      const savedEntry: JournalEntry = {
        id: entryId,
        title: journalTitle.trim(),
        content: journalContent.trim(),
        date:
          entries.find((entry) => entry.id === entryId)?.date ||
          today ||
          todayString(),
        photo_paths: allPaths,
      };

      setEntries((previous) =>
        editingEntry
          ? previous.map((entry) =>
              entry.id === entryId ? savedEntry : entry
            )
          : [savedEntry, ...previous]
      );

      setJournalTitle("");
      setJournalContent("");
      setEditingEntry(null);
      setSelectedPhotos([]);
      setMessage("Journal entry saved successfully.");
    } catch (error) {
      console.error(error);
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to save journal entry."
      );
    } finally {
      setLoadingAction(false);
    }
  };

  const editEntry = (entry: JournalEntry) => {
    setEditingEntry(entry.id);
    setJournalTitle(entry.title);
    setJournalContent(entry.content);
    setSelectedPhotos([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Remove a saved photo from storage and from its journal entry.
  const deleteJournalPhoto = async (entry: JournalEntry, path: string) => {
    if (!window.confirm("Remove this journal photo?")) return;

    setMessage("");

    const { error: storageError } = await supabase.storage
      .from("journal-photos")
      .remove([path]);

    if (storageError) {
      setMessage(storageError.message);
      return;
    }

    const updatedPaths = entry.photo_paths.filter((item) => item !== path);

    const { error: updateError } = await supabase
      .from("journal_entries")
      .update({ photo_paths: updatedPaths })
      .eq("id", entry.id);

    if (updateError) {
      setMessage(updateError.message);
      return;
    }

    setEntries((previous) =>
      previous.map((item) =>
        item.id === entry.id
          ? { ...item, photo_paths: updatedPaths }
          : item
      )
    );

    const signedResults = await Promise.all(
      updatedPaths.map((item) =>
        supabase.storage.from("journal-photos").createSignedUrl(item, 3600)
      )
    );

    setPhotoUrls((previous) => ({
      ...previous,
      [entry.id]: signedResults
        .map((result) => result.data?.signedUrl)
        .filter((url): url is string => Boolean(url)),
    }));
  };

  // Delete journal entry and its stored photos.
  const deleteEntry = async (id: string) => {
    if (!window.confirm("Delete this journal entry and its photos?")) return;

    const entry = entries.find((item) => item.id === id);
    if (!entry) return;

    setMessage("");

    if (entry.photo_paths.length > 0) {
      const { error: photoError } = await supabase.storage
        .from("journal-photos")
        .remove(entry.photo_paths);

      if (photoError) {
        setMessage(photoError.message);
        return;
      }
    }

    const { error } = await supabase
      .from("journal_entries")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setEntries((previous) => previous.filter((item) => item.id !== id));

    setPhotoUrls((previous) => {
      const updated = { ...previous };
      delete updated[id];
      return updated;
    });

    if (editingEntry === id) {
      setEditingEntry(null);
      setJournalTitle("");
      setJournalContent("");
      setSelectedPhotos([]);
    }

    setMessage("Journal entry deleted.");
  };

  const changeMonth = (direction: number) => {
    const date = new Date(year, month + direction, 1);
    setMonth(date.getMonth());
    setYear(date.getFullYear());
  };

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const calendarDays = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  const selectedTasks = tasks.filter((task) => task.date === selectedDate);
  const completedTasks = tasks.filter((task) => task.completed).length;

  const monthName = new Date(year, month).toLocaleString("en-US", {
    month: "long",
  });

  const navItems = ["Calendar", "My Planner", "My Journal"];

  return (
    <div className="min-h-screen bg-[#100d18] text-[#f5f0ff]">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 border-b border-white/10 pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-purple-300">
            LADYLIBERTY WORKSPACE
          </p>

          <h1 className="mt-3 text-3xl font-semibold">
            {page === "Calendar"
              ? "Your Calendar"
              : page === "My Planner"
                ? "My Planner"
                : "Private Journal"}
          </h1>

          <p className="mt-2 text-sm text-purple-200/60">
            Organize your days, manage your goals, and keep your thoughts.
          </p>
        </header>

        <nav className="mb-8 flex flex-wrap gap-2">
          {navItems.map((item) => (
            <button
              key={item}
              onClick={() => setPage(item)}
              className={`rounded-xl px-5 py-3 text-sm transition ${
                page === item
                  ? "bg-purple-600 text-white"
                  : "border border-white/10 text-purple-100/70 hover:bg-white/5"
              }`}
            >
              {item}
            </button>
          ))}
        </nav>

        {message && (
          <div className="mb-6 rounded-xl border border-purple-400/20 bg-purple-500/10 p-4 text-sm text-purple-200">
            {message}
            <button
              onClick={() => setMessage("")}
              className="ml-3 text-purple-300 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {!loaded ? (
          <div className="rounded-3xl border border-white/10 bg-[#191425] p-10 text-center text-purple-200/70">
            Loading your workspace...
          </div>
        ) : (
          <>
            {page === "Calendar" && (
              <section className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
                <div className="rounded-3xl border border-white/10 bg-[#191425] p-5 md:p-7">
                  <div className="mb-7 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-purple-300">Monthly overview</p>
                      <h2 className="mt-1 text-2xl font-semibold">
                        {monthName} {year}
                      </h2>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => changeMonth(-1)}
                        className="rounded-lg border border-white/10 px-4 py-2 hover:bg-white/10"
                      >
                        ←
                      </button>
                      <button
                        onClick={() => changeMonth(1)}
                        className="rounded-lg border border-white/10 px-4 py-2 hover:bg-white/10"
                      >
                        →
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-2 text-center text-xs text-purple-300/70">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                      (day) => (
                        <div key={day} className="py-2">
                          {day}
                        </div>
                      )
                    )}
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {calendarDays.map((day, index) => {
                      if (!day) return <div key={`empty-${index}`} />;

                      const dateString = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      const hasTask = tasks.some(
                        (task) => task.date === dateString
                      );
                      const isSelected = selectedDate === dateString;
                      const isToday = today === dateString;

                      return (
                        <button
                          key={dateString}
                          onClick={() => setSelectedDate(dateString)}
                          className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm transition ${
                            isSelected
                              ? "bg-purple-600 text-white"
                              : "hover:bg-purple-500/20"
                          } ${isToday && !isSelected ? "border border-purple-400" : ""}`}
                        >
                          {day}
                          {hasTask && (
                            <span className="absolute bottom-2 h-1 w-1 rounded-full bg-purple-300" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-3xl border border-white/10 bg-[#191425] p-5 md:p-7">
                  <p className="text-sm text-purple-300">Selected date</p>
                  <h2 className="mb-6 mt-1 text-xl font-semibold">
                    {selectedDate || "Choose a date"}
                  </h2>

                  {selectedTasks.length === 0 ? (
                    <p className="rounded-xl bg-white/5 p-4 text-sm text-purple-100/50">
                      No activities scheduled for this date.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selectedTasks.map((task) => (
                        <div
                          key={task.id}
                          className="rounded-xl border border-white/10 p-4"
                        >
                          <p className="font-medium">{task.title}</p>
                          <p className="mt-1 text-xs text-purple-300">
                            {task.priority} priority
                            {task.completed ? " · Completed" : ""}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    onClick={() => {
                      setTaskDate(selectedDate || today);
                      setPage("My Planner");
                    }}
                    className="mt-6 w-full rounded-xl bg-purple-600 px-4 py-3 text-sm font-medium hover:bg-purple-500"
                  >
                    + Add an activity
                  </button>
                </div>
              </section>
            )}

            {page === "My Planner" && (
              <section className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
                <div className="rounded-3xl border border-white/10 bg-[#191425] p-6">
                  <p className="text-sm text-purple-300">Create a task</p>
                  <h2 className="mb-6 mt-1 text-xl font-semibold">
                    Plan something
                  </h2>

                  <label className="mb-2 block text-sm text-purple-100/70">
                    Task name
                  </label>
                  <input
                    value={taskTitle}
                    onChange={(event) => setTaskTitle(event.target.value)}
                    placeholder="e.g. Finish research paper"
                    className="mb-5 w-full rounded-xl border border-white/10 bg-[#100d18] p-3 text-sm outline-none focus:border-purple-400"
                  />

                  <label className="mb-2 block text-sm text-purple-100/70">
                    Due date
                  </label>
                  <input
                    type="date"
                    value={taskDate}
                    onChange={(event) => setTaskDate(event.target.value)}
                    className="mb-5 w-full rounded-xl border border-white/10 bg-[#100d18] p-3 text-sm outline-none focus:border-purple-400"
                  />

                  <label className="mb-2 block text-sm text-purple-100/70">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(event) => setPriority(event.target.value)}
                    className="mb-6 w-full rounded-xl border border-white/10 bg-[#100d18] p-3 text-sm outline-none"
                  >
                    <option>Low</option>
                    <option>Normal</option>
                    <option>High</option>
                  </select>

                  <button
                    onClick={addTask}
                    disabled={loadingAction}
                    className="w-full rounded-xl bg-purple-600 p-3 text-sm font-semibold hover:bg-purple-500 disabled:opacity-50"
                  >
                    {loadingAction ? "Saving..." : "Add to Planner"}
                  </button>
                </div>

                <div className="rounded-3xl border border-white/10 bg-[#191425] p-6">
                  <div className="mb-6 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-purple-300">Your activities</p>
                      <h2 className="mt-1 text-xl font-semibold">Task list</h2>
                    </div>
                    <div className="rounded-xl bg-purple-500/15 px-4 py-2 text-sm text-purple-200">
                      {completedTasks}/{tasks.length} completed
                    </div>
                  </div>

                  {tasks.length === 0 ? (
                    <p className="rounded-xl bg-white/5 p-5 text-sm text-purple-100/50">
                      Your planner is empty. Add your first task.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {[...tasks]
                        .sort((a, b) => a.date.localeCompare(b.date))
                        .map((task) => (
                          <div
                            key={task.id}
                            className="flex items-start gap-3 rounded-xl border border-white/10 p-4"
                          >
                            <input
                              type="checkbox"
                              checked={task.completed}
                              onChange={() => toggleTask(task.id)}
                              className="mt-1 h-4 w-4 accent-purple-500"
                            />

                            <div className="min-w-0 flex-1">
                              <p
                                className={`font-medium ${
                                  task.completed
                                    ? "text-purple-100/40 line-through"
                                    : ""
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="mt-1 text-xs text-purple-300/70">
                                {task.date} · {task.priority} priority
                              </p>
                            </div>

                            <button
                              onClick={() => deleteTask(task.id)}
                              className="text-xs text-red-300 hover:text-red-200"
                            >
                              Delete
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {page === "My Journal" && (
              <section className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
                <div className="rounded-3xl border border-white/10 bg-[#191425] p-6">
                  <p className="text-sm text-purple-300">A space just for you</p>
                  <h2 className="mb-6 mt-1 text-xl font-semibold">
                    {editingEntry ? "Edit your entry" : "Write in your journal"}
                  </h2>

                  <label className="mb-2 block text-sm text-purple-100/70">
                    Entry title
                  </label>
                  <input
                    value={journalTitle}
                    onChange={(event) => setJournalTitle(event.target.value)}
                    placeholder="Give this entry a title"
                    className="mb-5 w-full rounded-xl border border-white/10 bg-[#100d18] p-3 text-sm outline-none focus:border-purple-400"
                  />

                  <label className="mb-2 block text-sm text-purple-100/70">
                    Your thoughts
                  </label>
                  <textarea
                    value={journalContent}
                    onChange={(event) => setJournalContent(event.target.value)}
                    placeholder="Write whatever is on your mind..."
                    rows={10}
                    className="mb-5 w-full resize-y rounded-xl border border-white/10 bg-[#100d18] p-3 text-sm leading-7 outline-none focus:border-purple-400"
                  />

                  <label className="mb-2 block text-sm text-purple-100/70">
                    Add photos to your journal
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(event) =>
                      setSelectedPhotos(Array.from(event.target.files || []))
                    }
                    className="mb-3 w-full rounded-xl border border-white/10 bg-[#100d18] p-3 text-sm text-purple-100/70 file:mr-3 file:rounded-lg file:border-0 file:bg-purple-600 file:px-3 file:py-2 file:text-white"
                  />

                  {selectedPhotos.length > 0 && (
                    <p className="mb-5 text-xs text-purple-300">
                      {selectedPhotos.length} photo(s) selected for upload.
                    </p>
                  )}

                  <p className="mb-5 text-xs text-purple-100/40">
                    Your journal photos are stored privately in your account.
                  </p>

                  <button
                    onClick={saveJournalEntry}
                    disabled={loadingAction}
                    className="w-full rounded-xl bg-purple-600 p-3 text-sm font-semibold hover:bg-purple-500 disabled:opacity-50"
                  >
                    {loadingAction
                      ? "Saving..."
                      : editingEntry
                        ? "Save Changes"
                        : "Save Journal Entry"}
                  </button>

                  {editingEntry && (
                    <button
                      onClick={() => {
                        setEditingEntry(null);
                        setJournalTitle("");
                        setJournalContent("");
                        setSelectedPhotos([]);
                      }}
                      className="mt-3 w-full rounded-xl border border-white/10 p-3 text-sm hover:bg-white/5"
                    >
                      Cancel Editing
                    </button>
                  )}
                </div>

                <div className="rounded-3xl border border-white/10 bg-[#191425] p-6">
                  <p className="text-sm text-purple-300">Your personal collection</p>
                  <h2 className="mb-6 mt-1 text-xl font-semibold">
                    Journal Entries ({entries.length})
                  </h2>

                  {entries.length === 0 ? (
                    <p className="rounded-xl bg-white/5 p-5 text-sm text-purple-100/50">
                      No entries yet. Your personal journal starts here.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {entries.map((entry) => (
                        <article
                          key={entry.id}
                          className="rounded-2xl border border-white/10 p-5"
                        >
                          <p className="text-xs text-purple-300">{entry.date}</p>
                          <h3 className="mt-2 text-lg font-semibold">
                            {entry.title}
                          </h3>
                          <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-purple-100/65">
                            {entry.content}
                          </p>

                          {photoUrls[entry.id]?.length > 0 && (
                            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                              {photoUrls[entry.id].map((url, index) => (
                                <div
                                  key={`${entry.id}-photo-${index}`}
                                  className="overflow-hidden rounded-xl border border-white/10"
                                >
                                  <a href={url} target="_blank" rel="noreferrer">
                                    <img
                                      src={url}
                                      alt={`Journal photo ${index + 1}`}
                                      className="h-32 w-full object-cover"
                                    />
                                  </a>
                                </div>
                              ))}
                            </div>
                          )}

                          {entry.photo_paths.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {entry.photo_paths.map((path, index) => (
                                <button
                                  key={path}
                                  onClick={() => deleteJournalPhoto(entry, path)}
                                  className="text-xs text-red-300 hover:text-red-200"
                                >
                                  Remove photo {index + 1}
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="mt-5 flex gap-4 text-xs">
                            <button
                              onClick={() => editEntry(entry)}
                              className="text-purple-300 hover:text-purple-200"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => deleteEntry(entry.id)}
                              className="text-red-300 hover:text-red-200"
                            >
                              Delete
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}
          </>
        )}

        <footer className="mt-10 border-t border-white/10 py-6 text-center text-xs text-purple-200/40">
          LADYLIBERTY · Your space to plan, reflect, and grow.
        </footer>
      </div>
    </div>
  );
}
