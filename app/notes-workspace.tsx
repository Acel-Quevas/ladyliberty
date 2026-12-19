
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "./supabase-client";

type Note = {
  id: string;
  title: string;
  content: string;
  category: string;
  updated: string;
  folder: string | null;
};

type Folder = {
  id: string;
  name: string;
};

type EditableField = "title" | "content" | "category";

const categories = [
  "All",
  "Research",
  "Classes",
  "Personal",
  "Mathematics",
  "Science",
  "Uncategorized",
];

export default function NotesWorkspace() {
  const supabase = useMemo(() => createClient(), []);

  const [notes, setNotes] = useState<Note[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [error, setError] = useState("");

  const currentUserIdRef = useRef<string | null>(null);
  const requestNumberRef = useRef(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());

  const current = notes.find((note) => note.id === selected);

  function cancelPendingSave() {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }

  function clearWorkspace() {
    cancelPendingSave();
    requestNumberRef.current += 1;
    currentUserIdRef.current = null;

    setNotes([]);
    setFolders([]);
    setSelected(null);
    setActiveFolder(null);
    setEditing(false);
    setLoading(false);
    setSaving(false);
    setSaveMessage("");
    setError("");
  }

  // LOAD ONLY THE SIGNED-IN USER'S NOTES
  async function loadData(userId: string) {
    if (!userId) return;

    const requestNumber = ++requestNumberRef.current;

    currentUserIdRef.current = userId;

    cancelPendingSave();
    setNotes([]);
    setFolders([]);
    setSelected(null);
    setActiveFolder(null);
    setEditing(false);
    setLoading(true);
    setSaving(false);
    setSaveMessage("");
    setError("");

    const [notesResult, foldersResult] = await Promise.all([
      supabase
        .from("notes")
        .select("id, user_id, title, content, category, folder, updated_at")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false }),

      supabase
        .from("folders")
        .select("id, user_id, name")
        .eq("user_id", userId)
        .order("created_at", { ascending: true }),
    ]);

    if (
      requestNumber !== requestNumberRef.current ||
      currentUserIdRef.current !== userId
    ) {
      return;
    }

    if (notesResult.error || foldersResult.error) {
      setError(
        notesResult.error?.message ||
          foldersResult.error?.message ||
          "Unable to load your workspace."
      );
      setLoading(false);
      return;
    }

    const loadedFolders: Folder[] = (foldersResult.data || [])
      .filter((row) => row.user_id === userId)
      .map((row) => ({
        id: row.id,
        name: row.name,
      }));

    const loadedNotes: Note[] = (notesResult.data || [])
      .filter((row) => row.user_id === userId)
      .map((row) => ({
        id: row.id,
        title: row.title,
        content: row.content || "",
        category: row.category || "Uncategorized",
        updated: row.updated_at
          ? new Date(row.updated_at).toLocaleString()
          : "Recently",
        folder: row.folder || null,
      }));

    setFolders(loadedFolders);
    setNotes(loadedNotes);
    setLoading(false);
  }

  // AUTHENTICATION AND ACCOUNT SWITCHING
  useEffect(() => {
    let mounted = true;

    async function initialize() {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!mounted) return;

      if (authError || !user) {
        clearWorkspace();
        setError("Please sign in to access your notes.");
        return;
      }

      if (currentUserIdRef.current !== user.id) {
        await loadData(user.id);
      }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      const newUserId = session?.user?.id || null;

      if (!newUserId) {
        clearWorkspace();
        return;
      }

      if (currentUserIdRef.current !== newUserId) {
        void loadData(newUserId);
      }
    });

    void initialize();

    return () => {
      mounted = false;
      cancelPendingSave();
      requestNumberRef.current += 1;
      subscription.unsubscribe();
    };
  }, [supabase]);

  // VERIFY ACCOUNT BEFORE DATABASE ACTIONS
  async function getVerifiedUserId() {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Your session has expired. Please sign in again.");
      return null;
    }

    if (
      !currentUserIdRef.current ||
      user.id !== currentUserIdRef.current
    ) {
      clearWorkspace();
      setError("Your account has changed. Please refresh the page.");
      return null;
    }

    return user.id;
  }

  // DEBOUNCED AUTO-SAVE
  function scheduleSave(
    noteId: string,
    userId: string,
    field: EditableField,
    value: string
  ) {
    cancelPendingSave();

    setSaveMessage("Unsaved changes");
    setError("");

    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;

      saveQueueRef.current = saveQueueRef.current.then(async () => {
        if (currentUserIdRef.current !== userId) return;

        setSaving(true);
        setSaveMessage("Saving...");

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (
          authError ||
          !user ||
          user.id !== userId ||
          currentUserIdRef.current !== userId
        ) {
          setSaving(false);
          setSaveMessage("");
          setError("Account verification failed. Please sign in again.");
          return;
        }

        const { data, error: updateError } = await supabase
          .from("notes")
          .update({
            [field]: value,
            updated_at: new Date().toISOString(),
          })
          .eq("id", noteId)
          .eq("user_id", userId)
          .select("id");

        if (currentUserIdRef.current !== userId) return;

        setSaving(false);

        if (updateError || !data || data.length === 0) {
          setSaveMessage("Save failed");
          setError(updateError?.message || "Unable to save your note.");
          return;
        }

        setSaveMessage("All changes saved");
      });
    }, 700);
  }

  // CHANGE TEXT IMMEDIATELY, SAVE IN BACKGROUND
  function updateNote(field: EditableField, value: string) {
    if (!current || !currentUserIdRef.current) return;

    const noteId = current.id;
    const userId = currentUserIdRef.current;

    setNotes((old) =>
      old.map((note) =>
        note.id === noteId
          ? {
              ...note,
              [field]: value,
              updated: "Just now",
            }
          : note
      )
    );

    scheduleSave(noteId, userId, field, value);
  }

  // CREATE NOTE
  async function createNote() {
    if (saving || loading) return;

    cancelPendingSave();
    setSaving(true);
    setError("");

    const userId = await getVerifiedUserId();

    if (!userId) {
      setSaving(false);
      return;
    }

    const selectedFolderName =
      folders.find((folder) => folder.id === activeFolder)?.name || null;

    const { data, error: insertError } = await supabase
      .from("notes")
      .insert({
        user_id: userId,
        title: "Untitled Note",
        content: "",
        category: "Personal",
        folder: selectedFolderName,
      })
      .select()
      .single();

    if (currentUserIdRef.current !== userId) {
      setSaving(false);
      return;
    }

    if (insertError) {
      setError(insertError.message);
      setSaving(false);
      return;
    }

    const newNote: Note = {
      id: data.id,
      title: data.title,
      content: data.content || "",
      category: data.category || "Personal",
      updated: "Just now",
      folder: data.folder || null,
    };

    setNotes((old) => [newNote, ...old]);
    setSelected(newNote.id);
    setEditing(true);
    setSaving(false);
    setSaveMessage("Ready to write");
  }

  // UPDATE FOLDER ASSIGNMENT
  async function updateNoteFolder(folderId: string | null) {
    if (!current) return;

    cancelPendingSave();

    const userId = await getVerifiedUserId();
    if (!userId) return;

    const noteId = current.id;

    const folderName =
      folders.find((folder) => folder.id === folderId)?.name || null;

    const { data, error: updateError } = await supabase
      .from("notes")
      .update({
        folder: folderName,
        updated_at: new Date().toISOString(),
      })
      .eq("id", noteId)
      .eq("user_id", userId)
      .select("id");

    if (currentUserIdRef.current !== userId) return;

    if (updateError || !data || data.length === 0) {
      setError(updateError?.message || "Unable to update the folder.");
      return;
    }

    setNotes((old) =>
      old.map((note) =>
        note.id === noteId
          ? { ...note, folder: folderName, updated: "Just now" }
          : note
      )
    );
  }

  // CREATE FOLDER
  async function createFolder() {
    if (loading) return;

    const name = window.prompt("Enter your new folder name:");

    if (!name || !name.trim()) return;

    const cleanName = name.trim();

    if (
      folders.some(
        (folder) => folder.name.toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      window.alert("A folder with this name already exists.");
      return;
    }

    const userId = await getVerifiedUserId();
    if (!userId) return;

    const { data, error: insertError } = await supabase
      .from("folders")
      .insert({
        user_id: userId,
        name: cleanName,
      })
      .select("id, user_id, name")
      .single();

    if (currentUserIdRef.current !== userId) return;

    if (insertError) {
      setError(insertError.message);
      return;
    }

    if (data.user_id !== userId) {
      setError("Account verification failed.");
      return;
    }

    setFolders((old) => [...old, { id: data.id, name: data.name }]);
  }

  // DELETE NOTE
  async function deleteNote() {
    if (!selected) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete this note?"
    );

    if (!confirmed) return;

    cancelPendingSave();

    const userId = await getVerifiedUserId();
    if (!userId) return;

    const noteId = selected;

    const { data, error: deleteError } = await supabase
      .from("notes")
      .delete()
      .eq("id", noteId)
      .eq("user_id", userId)
      .select("id");

    if (currentUserIdRef.current !== userId) return;

    if (deleteError || !data || data.length === 0) {
      setError(deleteError?.message || "Unable to delete this note.");
      return;
    }

    setNotes((old) => old.filter((note) => note.id !== noteId));
    setSelected(null);
    setEditing(false);
    setSaveMessage("");
  }

  // FILTER NOTES
  const filtered = notes.filter((note) => {
    const matchesSearch = `${note.title} ${note.content} ${note.category}`
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesCategory =
      activeCategory === "All" ||
      (activeCategory === "Uncategorized"
        ? !note.category || note.category === "Uncategorized"
        : note.category === activeCategory);

    const matchesFolder =
      activeFolder === null ||
      note.folder ===
        folders.find((folder) => folder.id === activeFolder)?.name;

    return matchesSearch && matchesCategory && matchesFolder;
  });

  return (
    <div className="grid min-h-[650px] overflow-hidden rounded-2xl border border-white/10 bg-[#171222] md:grid-cols-[270px_1fr]">
      <aside className="border-b border-white/10 p-5 md:border-b-0 md:border-r">
        <div className="mb-6 flex items-center justify-between">
          <h3 className="text-lg font-semibold">My Notes</h3>

          <button
            onClick={createNote}
            disabled={saving || loading}
            className="rounded-lg bg-violet-600 px-3 py-2 text-sm hover:bg-violet-500 disabled:opacity-50"
          >
            + New
          </button>
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search your notes..."
          className="mb-5 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none placeholder:text-gray-500 focus:border-violet-400"
        />

        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-gray-500">
          Categories
        </p>

        <div className="mb-5 flex flex-wrap gap-2">
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => setActiveCategory(category)}
              className={`rounded-lg px-3 py-2 text-xs transition ${
                activeCategory === category
                  ? "bg-violet-600 text-white"
                  : "bg-white/5 text-gray-400 hover:bg-white/10"
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        <div className="mb-6 border-t border-white/10 pt-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-500">
              My Folders
            </p>

            <button
              onClick={createFolder}
              disabled={loading}
              className="text-xs text-violet-300 hover:text-violet-200"
            >
              + New Folder
            </button>
          </div>

          <div className="space-y-1">
            <button
              onClick={() => setActiveFolder(null)}
              className={`w-full rounded-lg px-3 py-2 text-left text-sm ${
                activeFolder === null
                  ? "bg-violet-500/15 text-violet-200"
                  : "text-gray-400 hover:bg-white/5"
              }`}
            >
              📂 All Folders
            </button>

            {folders.map((folder) => (
              <button
                key={folder.id}
                onClick={() => setActiveFolder(folder.id)}
                className={`w-full rounded-lg px-3 py-2 text-left text-sm ${
                  activeFolder === folder.id
                    ? "bg-violet-500/15 text-violet-200"
                    : "text-gray-400 hover:bg-white/5"
                }`}
              >
                📁 {folder.name}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-white/10 pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-gray-500">
            All Notes · {filtered.length}
          </p>

          {loading ? (
            <p className="py-5 text-center text-xs text-gray-500">
              Loading your cloud notes...
            </p>
          ) : (
            <div className="space-y-2">
              {filtered.map((note) => (
                <button
                  key={note.id}
                  onClick={() => {
                    cancelPendingSave();
                    setSelected(note.id);
                    setEditing(false);
                    setSaveMessage("");
                  }}
                  className={`w-full rounded-xl p-3 text-left transition ${
                    selected === note.id
                      ? "border border-violet-400/30 bg-violet-500/15"
                      : "bg-white/[0.03] hover:bg-white/[0.07]"
                  }`}
                >
                  <p className="truncate text-sm font-medium">
                    {note.title}
                  </p>

                  <p className="mt-1 truncate text-xs text-gray-500">
                    {note.content || "No content yet"}
                  </p>

                  <p className="mt-2 text-[10px] text-violet-300">
                    {note.category} · {note.updated}
                  </p>
                </button>
              ))}

              {filtered.length === 0 && (
                <p className="py-5 text-center text-xs text-gray-500">
                  No notes found.
                </p>
              )}
            </div>
          )}
        </div>
      </aside>

      <section className="min-w-0 p-5 md:p-8">
        {error && (
          <div className="mb-5 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {current ? (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-gray-500">
                  MY NOTES / {current.category.toUpperCase()}
                </p>
                <p className="mt-2 text-xs text-violet-300">
                  {saving ? "Saving..." : saveMessage || " "}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setEditing(!editing)}
                  className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:bg-white/5"
                >
                  {editing ? "Done" : "Edit"}
                </button>

                <button
                  onClick={deleteNote}
                  className="rounded-lg border border-red-400/20 px-4 py-2 text-sm text-red-300 hover:bg-red-400/10"
                >
                  Delete
                </button>
              </div>
            </div>

            {editing ? (
              <>
                <input
                  value={current.title}
                  onChange={(e) => updateNote("title", e.target.value)}
                  placeholder="Note title"
                  className="mb-4 w-full border-b border-white/10 bg-transparent pb-4 text-2xl font-semibold outline-none focus:border-violet-400"
                />

                <label className="mb-2 block text-xs text-gray-400">
                  Category
                </label>

                <select
                  value={current.category}
                  onChange={(e) => updateNote("category", e.target.value)}
                  className="mb-5 block rounded-lg border border-white/10 bg-[#211a30] px-3 py-2 text-sm text-white outline-none focus:border-violet-400"
                >
                  {categories
                    .filter(
                      (category) =>
                        category !== "All" &&
                        category !== "Uncategorized"
                    )
                    .map((category) => (
                      <option
                        key={category}
                        value={category}
                        className="bg-[#211a30]"
                      >
                        {category}
                      </option>
                    ))}
                </select>

                <label className="mb-2 block text-xs text-gray-400">
                  Folder
                </label>

                <select
                  value={
                    folders.find(
                      (folder) => folder.name === current.folder
                    )?.id || ""
                  }
                  onChange={(e) =>
                    updateNoteFolder(e.target.value || null)
                  }
                  className="mb-5 block rounded-lg border border-white/10 bg-[#211a30] px-3 py-2 text-sm text-white outline-none focus:border-violet-400"
                >
                  <option value="" className="bg-[#211a30]">
                    No Folder
                  </option>

                  {folders.map((folder) => (
                    <option
                      key={folder.id}
                      value={folder.id}
                      className="bg-[#211a30]"
                    >
                      {folder.name}
                    </option>
                  ))}
                </select>

                <textarea
                  value={current.content}
                  onChange={(e) => updateNote("content", e.target.value)}
                  placeholder="Start writing your thoughts..."
                  className="min-h-[350px] w-full resize-y rounded-xl bg-white/[0.03] p-4 text-sm leading-7 text-gray-200 outline-none focus:ring-1 focus:ring-violet-400"
                />
              </>
            ) : (
              <>
                <h2 className="mb-3 text-3xl font-semibold">
                  {current.title}
                </h2>

                <p className="mb-2 text-xs text-violet-300">
                  {current.category} · Updated {current.updated}
                </p>

                <p className="mb-8 text-xs text-gray-500">
                  Folder: {current.folder || "No Folder"}
                </p>

                <p className="whitespace-pre-wrap text-sm leading-8 text-gray-300">
                  {current.content ||
                    "This note is empty. Click Edit to start writing."}
                </p>
              </>
            )}
          </>
        ) : (
          <div className="flex min-h-[450px] flex-col items-center justify-center text-center">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/10 text-3xl text-violet-300">
              ✎
            </div>

            <h2 className="text-xl font-semibold">
              {loading
                ? "Loading your workspace..."
                : "Your thoughts, your space."}
            </h2>

            <p className="mt-2 max-w-sm text-sm leading-6 text-gray-500">
              Create notes, organize your ideas, and keep your study materials
              in one place.
            </p>

            <button
              onClick={createNote}
              disabled={loading || saving}
              className="mt-6 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50"
            >
              Create your first note
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
