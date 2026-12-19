
"use client";

import { FormEvent, useEffect, useState } from "react";
import { createClient } from "./supabase-client";

type Book = {
  id: string;
  title: string;
  authors: string;
  year: string;
  description: string;
  cover: string;
  source: string;
  link: string;
  access: string;
};

type SavedBookRow = {
  book_id: string | null;
  title: string;
  authors: string | null;
  cover_url: string | null;
  book_url: string | null;
  source: string | null;
};

export default function OnlineLibrarySearch() {
  const supabase = createClient();

  const [query, setQuery] = useState("");
  const [books, setBooks] = useState<Book[]>([]);
  const [savedBooks, setSavedBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingBooks, setSavingBooks] = useState<string[]>([]);
  const [searched, setSearched] = useState(false);
  const [activeTab, setActiveTab] = useState("Discover");
  const [googleStatus, setGoogleStatus] = useState("");
  const [openStatus, setOpenStatus] = useState("");
  const [error, setError] = useState("");
  const [userId, setUserId] = useState("");

  useEffect(() => {
    async function loadSavedBooks() {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setError("Please log in to access your reading list.");
        return;
      }

      setUserId(user.id);

      const { data, error: fetchError } = await supabase
        .from("reading_list")
        .select(
          "book_id, title, authors, cover_url, book_url, source"
        )
        .eq("user_id", user.id)
        .eq("item_type", "book")
        .order("created_at", { ascending: false });

      if (fetchError) {
        setError("Unable to load your saved books. Please try again.");
        console.error(fetchError);
        return;
      }

      let rows = (data || []) as SavedBookRow[];

      // Migrate previously saved browser books if the cloud list is empty.
      if (rows.length === 0) {
        try {
          const localSaved = localStorage.getItem(
            "ladyliberty-reading-list"
          );

          if (localSaved) {
            const oldBooks: Book[] = JSON.parse(localSaved);

            if (oldBooks.length > 0) {
              const records = oldBooks.map((book) => ({
                user_id: user.id,
                item_type: "book",
                book_id: book.id,
                title: book.title,
                authors: book.authors,
                cover_url: book.cover,
                book_url: book.link,
                source: book.source,
              }));

              const { error: migrationError } = await supabase
                .from("reading_list")
                .insert(records);

              if (!migrationError) {
                const { data: migratedData } = await supabase
                  .from("reading_list")
                  .select(
                    "book_id, title, authors, cover_url, book_url, source"
                  )
                  .eq("user_id", user.id)
                  .eq("item_type", "book")
                  .order("created_at", { ascending: false });

                rows = (migratedData || []) as SavedBookRow[];
              }
            }
          }
        } catch (migrationError) {
          console.error("Reading list migration:", migrationError);
        }
      }

      const mappedBooks: Book[] = rows
        .filter((row) => row.book_id)
        .map((row) => ({
          id: row.book_id!,
          title: row.title,
          authors: row.authors || "Unknown author",
          year: "Year unavailable",
          description: "Saved to your personal reading list.",
          cover: row.cover_url || "",
          source: row.source || "Online Library",
          link: row.book_url || "",
          access: "Saved book",
        }));

      setSavedBooks(mappedBooks);
    }

    loadSavedBooks();
  }, []);

  async function toggleSave(book: Book) {
    if (!userId) {
      setError("Please log in before saving books.");
      return;
    }

    setError("");

    const exists = savedBooks.some((item) => item.id === book.id);

    setSavingBooks((previous) => [...previous, book.id]);

    if (exists) {
      const { error: deleteError } = await supabase
        .from("reading_list")
        .delete()
        .eq("user_id", userId)
        .eq("item_type", "book")
        .eq("book_id", book.id);

      if (deleteError) {
        setError("Unable to remove this book. Please try again.");
        console.error(deleteError);
      } else {
        setSavedBooks((previous) =>
          previous.filter((item) => item.id !== book.id)
        );
      }
    } else {
      const { error: insertError } = await supabase
        .from("reading_list")
        .insert({
          user_id: userId,
          item_type: "book",
          book_id: book.id,
          title: book.title,
          authors: book.authors,
          cover_url: book.cover,
          book_url: book.link,
          source: book.source,
        });

      if (insertError) {
        setError("Unable to save this book. Please try again.");
        console.error(insertError);
      } else {
        setSavedBooks((previous) => [book, ...previous]);
      }
    }

    setSavingBooks((previous) =>
      previous.filter((id) => id !== book.id)
    );
  }

  async function searchBooks(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!query.trim()) return;

    setLoading(true);
    setSearched(true);
    setError("");
    setBooks([]);
    setGoogleStatus("Searching...");
    setOpenStatus("Searching...");

    const term = encodeURIComponent(query.trim());

    const googleRequest = fetch(
      `https://www.googleapis.com/books/v1/volumes?q=${term}&maxResults=20&printType=books`
    ).then(async (response) => {
      if (!response.ok) {
        throw new Error("Google Books unavailable");
      }

      const data = await response.json();

      const results: Book[] = (data.items || []).map((item: any) => {
        const info = item.volumeInfo || {};
        const access = item.accessInfo?.viewability;

        return {
          id: `google-${item.id}`,
          title: info.title || "Untitled",
          authors: info.authors?.join(", ") || "Unknown author",
          year: info.publishedDate || "Year unavailable",
          description:
            info.description || "No description available.",
          cover:
            info.imageLinks?.thumbnail?.replace(
              "http://",
              "https://"
            ) || "",
          source: "Google Books",
          link: info.previewLink || info.infoLink || "",
          access:
            access === "ALL_PAGES"
              ? "Full view available"
              : access === "PARTIAL"
              ? "Preview available"
              : "Details only",
        };
      });

      return results;
    });

    const openRequest = fetch(
      `https://openlibrary.org/search.json?q=${term}&limit=20&fields=key,title,author_name,first_publish_year,cover_i,edition_count`
    ).then(async (response) => {
      if (!response.ok) {
        throw new Error("Open Library unavailable");
      }

      const data = await response.json();

      const results: Book[] = (data.docs || []).map((item: any) => ({
        id: `open-${item.key}`,
        title: item.title || "Untitled",
        authors: item.author_name?.join(", ") || "Unknown author",
        year: item.first_publish_year
          ? String(item.first_publish_year)
          : "Year unavailable",
        description: item.edition_count
          ? `${item.edition_count} recorded editions.`
          : "No additional description available.",
        cover: item.cover_i
          ? `https://covers.openlibrary.org/b/id/${item.cover_i}-M.jpg`
          : "",
        source: "Open Library",
        link: `https://openlibrary.org${item.key}`,
        access: "View catalog record",
      }));

      return results;
    });

    const [googleResult, openResult] = await Promise.allSettled([
      googleRequest,
      openRequest,
    ]);

    let combined: Book[] = [];

    if (googleResult.status === "fulfilled") {
      combined = [...combined, ...googleResult.value];
      setGoogleStatus(`${googleResult.value.length} books found`);
    } else {
      setGoogleStatus("Unavailable");
    }

    if (openResult.status === "fulfilled") {
      combined = [...combined, ...openResult.value];
      setOpenStatus(`${openResult.value.length} books found`);
    } else {
      setOpenStatus("Unavailable");
    }

    setBooks(combined);

    if (
      googleResult.status === "rejected" &&
      openResult.status === "rejected"
    ) {
      setError(
        "Both book catalogs are currently unavailable. Please try again later."
      );
    } else if (combined.length === 0) {
      setError("No books found. Try another title or author.");
    }

    setLoading(false);
  }

  const visibleBooks =
    activeTab === "Saved"
      ? savedBooks
      : books.filter((book) => {
          if (activeTab === "Google Books") {
            return book.source === "Google Books";
          }

          if (activeTab === "Open Library") {
            return book.source === "Open Library";
          }

          return true;
        });

  return (
    <main className="min-h-screen bg-[#100b17] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-purple-400">
            LADYLIBERTY LIBRARY
          </p>

          <h1 className="text-3xl font-semibold sm:text-4xl">
            Discover Books
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-purple-200/60">
            One search. Two online catalogs. Discover books, explore
            authors, and build your personal reading list.
          </p>
        </div>

        <form
          onSubmit={searchBooks}
          className="mb-5 flex flex-col gap-3 sm:flex-row"
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search books, authors, or keywords..."
            className="w-full rounded-xl border border-purple-900/70 bg-[#191220] px-5 py-4 text-sm outline-none placeholder:text-purple-300/40 focus:border-purple-400"
          />

          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="rounded-xl bg-purple-600 px-8 py-4 text-sm font-semibold hover:bg-purple-500 disabled:opacity-50"
          >
            {loading ? "Searching..." : "Search"}
          </button>
        </form>

        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-purple-900/50 bg-[#191220] p-4">
            <p className="text-xs text-purple-300/50">Google Books</p>
            <p className="mt-1 text-sm font-medium">
              {googleStatus || "Ready to search"}
            </p>
          </div>

          <div className="rounded-xl border border-purple-900/50 bg-[#191220] p-4">
            <p className="text-xs text-purple-300/50">Open Library</p>
            <p className="mt-1 text-sm font-medium">
              {openStatus || "Ready to search"}
            </p>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap gap-2">
          {["Discover", "Google Books", "Open Library", "Saved"].map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-full px-4 py-2 text-xs transition ${
                  activeTab === tab
                    ? "bg-purple-600 text-white"
                    : "border border-purple-900/60 bg-[#191220] text-purple-200/70 hover:bg-purple-900/40"
                }`}
              >
                {tab}
                {tab === "Saved" ? ` (${savedBooks.length})` : ""}
              </button>
            )
          )}
        </div>

        {loading && (
          <div className="py-16 text-center text-sm text-purple-200/60">
            Searching Google Books and Open Library...
          </div>
        )}

        {error && !loading && (
          <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            {error}
          </div>
        )}

        {!loading && activeTab === "Discover" && !searched && (
          <div className="rounded-2xl border border-purple-900/50 bg-gradient-to-br from-[#251632] to-[#15101d] px-6 py-16 text-center">
            <div className="mb-4 text-4xl text-purple-300">❧</div>

            <h2 className="text-xl font-semibold">
              Your next favorite book awaits.
            </h2>

            <p className="mt-3 text-sm text-purple-200/50">
              Search for novels, fiction, academic books, and more.
            </p>
          </div>
        )}

        {!loading && visibleBooks.length > 0 && (
          <>
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {activeTab === "Saved"
                  ? "My Reading List"
                  : "Search Results"}
              </h2>

              <span className="text-xs text-purple-300/50">
                {visibleBooks.length} books
              </span>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleBooks.map((book) => {
                const isSaved = savedBooks.some(
                  (item) => item.id === book.id
                );

                const isSaving = savingBooks.includes(book.id);

                return (
                  <article
                    key={book.id}
                    className="flex gap-4 rounded-2xl border border-purple-900/50 bg-[#191220] p-4 transition hover:border-purple-600/70"
                  >
                    <div className="h-40 w-28 shrink-0 overflow-hidden rounded-lg bg-[#2a1b36]">
                      {book.cover ? (
                        <img
                          src={book.cover}
                          alt={book.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center px-2 text-center text-xs text-purple-200/40">
                          No cover available
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] uppercase tracking-wider text-purple-400">
                        {book.source}
                      </span>

                      <h3 className="mt-1 line-clamp-3 text-sm font-semibold leading-5">
                        {book.title}
                      </h3>

                      <p className="mt-2 text-xs text-purple-300/70">
                        {book.authors}
                      </p>

                      <p className="mt-1 text-xs text-purple-300/50">
                        {book.year}
                      </p>

                      <p className="mt-3 line-clamp-3 text-xs leading-5 text-purple-100/50">
                        {book.description}
                      </p>

                      <p className="mt-2 text-[10px] text-purple-300/50">
                        {book.access}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">
                        {book.link && (
                          <a
                            href={book.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-purple-600 px-3 py-2 text-[10px] font-semibold hover:bg-purple-500"
                          >
                            View Book
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => toggleSave(book)}
                          disabled={isSaving}
                          className="rounded-lg border border-purple-700/60 px-3 py-2 text-[10px] text-purple-200 hover:bg-purple-900/40 disabled:opacity-50"
                        >
                          {isSaving
                            ? "Saving..."
                            : isSaved
                            ? "Remove Saved"
                            : "♡ Save"}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {!loading &&
          activeTab === "Saved" &&
          savedBooks.length === 0 && (
            <div className="rounded-2xl border border-purple-900/50 bg-[#191220] p-12 text-center">
              <h2 className="font-semibold">
                Your reading list is empty.
              </h2>

              <p className="mt-2 text-sm text-purple-200/50">
                Discover a book and click Save to add it here.
              </p>
            </div>
          )}

        <div className="mt-10 border-t border-purple-900/40 pt-5 text-xs leading-5 text-purple-200/40">
          Book details are retrieved from Google Books and Open Library.
          Reading and preview availability depends on each provider&apos;s
          access permissions and copyright restrictions. Saved books
          are stored in your LADYLIBERTY account.
        </div>
      </div>
    </main>
  );
}
