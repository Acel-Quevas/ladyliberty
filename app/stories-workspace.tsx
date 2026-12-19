"use client";

import { useEffect, useState } from "react";
import { createClient } from "./supabase-client";

type Chapter = {
  id: string;
  title: string;
  content: string;
  chapter_number: number;
};

type Story = {
  id: string;
  title: string;
  author: string;
  genre: string;
  description: string;
  cover: string;
  chapters: Chapter[];
  likes: number;
  published: boolean;
  updated: string;
  user_id?: string;
  isSample?: boolean;
};

type Comment = {
  id: string;
  storyId: string;
  text: string;
  author: string;
};

const genres = [
  "All",
  "Romance",
  "Fantasy",
  "Mystery",
  "Horror",
  "Fiction",
  "Sci-Fi",
  "Young Adult",
];

const defaultCover =
  "https://images.unsplash.com/photo-1519682337058-a94d519337bc?w=600";

const initialStories: Story[] = [
  {
    id: "sample-1",
    title: "The Things We Never Said",
    author: "Lady Writer",
    genre: "Romance",
    description:
      "Two people, one unfinished story, and all the words they were too afraid to say. Sometimes love returns when we least expect it.",
    cover: "https://images.unsplash.com/photo-1519682337058-a94d519337bc?w=600",
    chapters: [
      {
        id: "sample-1-1",
        title: "The Beginning",
        chapter_number: 1,
        content:
          "The rain had always reminded her of him.\n\nNot because they had shared their first kiss under the rain, but because it was the last thing she remembered before everything changed.\n\nShe stood by the window, holding a letter she had never found the courage to send.\n\nSome stories do not end. They simply wait for another beginning.",
      },
      {
        id: "sample-1-2",
        title: "A Familiar Stranger",
        chapter_number: 2,
        content:
          "She never expected to see him again. But life has a strange way of bringing unfinished stories back to the people who wrote them.\n\nAnd there he was, standing at the other end of the hallway.",
      },
    ],
    likes: 248,
    published: true,
    updated: "Recently updated",
    isSample: true,
  },
  {
    id: "sample-2",
    title: "Kingdom of Forgotten Stars",
    author: "Moonlit Pages",
    genre: "Fantasy",
    description:
      "In a kingdom where memories are currency, one girl discovers that her forgotten past may be the key to saving an entire world.",
    cover: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600",
    chapters: [
      {
        id: "sample-2-1",
        title: "The Lost Kingdom",
        chapter_number: 1,
        content:
          "Beyond the mountains stood a kingdom that no map remembered.\n\nIts people traded memories for gold, and its rulers had forgotten their own names.\n\nBut one girl remembered everything.",
      },
    ],
    likes: 193,
    published: true,
    updated: "Recently updated",
    isSample: true,
  },
  {
    id: "sample-3",
    title: "The Last Alibi",
    author: "InkAndSilence",
    genre: "Mystery",
    description:
      "A quiet town. A missing person. Five suspects. And one secret that connects them all.",
    cover: "https://images.unsplash.com/photo-1509248961158-e54f6934749c?w=600",
    chapters: [
      {
        id: "sample-3-1",
        title: "Missing",
        chapter_number: 1,
        content:
          "The town of Ashford had never experienced a disappearance.\n\nUntil the morning the church bell rang thirteen times, and Eleanor Vale was nowhere to be found.",
      },
    ],
    likes: 156,
    published: true,
    updated: "Recently updated",
    isSample: true,
  },
  {
    id: "sample-4",
    title: "Letters to Tomorrow",
    author: "PaperHearts",
    genre: "Young Adult",
    description:
      "A collection of letters written to a future that may never come. A coming-of-age story about hope, friendship, and finding yourself.",
    cover: "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=600",
    chapters: [
      {
        id: "sample-4-1",
        title: "Dear Tomorrow",
        chapter_number: 1,
        content:
          "Dear Tomorrow,\n\nI hope you are kinder than today.\n\nI hope I have learned to forgive myself, to love without fear, and to believe that good things can still happen.",
      },
    ],
    likes: 121,
    published: true,
    updated: "Recently updated",
    isSample: true,
  },
];

export default function StoriesWorkspace() {
  const supabase = createClient();

  const [stories, setStories] = useState<Story[]>(initialStories);
  const [comments, setComments] = useState<Comment[]>([]);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [likedStories, setLikedStories] = useState<string[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");

  const [view, setView] = useState("Discover");
  const [genre, setGenre] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedStory, setSelectedStory] = useState<string | null>(null);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [commentInput, setCommentInput] = useState("");

  const [storyTitle, setStoryTitle] = useState("");
  const [storyGenre, setStoryGenre] = useState("Romance");
  const [storyDescription, setStoryDescription] = useState("");
  const [storyCover, setStoryCover] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterContent, setChapterContent] = useState("");
  const [editingStory, setEditingStory] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
    useEffect(() => {
    async function loadStories() {
      setLoaded(false);
      setMessage("");

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) {
        setMessage("Unable to verify your account. Please refresh the page.");
        setLoaded(true);
        return;
      }

      const currentUser = authData.user;
      setUserId(currentUser?.id ?? null);

      const { data: storyRows, error: storyError } = await supabase
        .from("stories")
        .select("*")
        .order("created_at", { ascending: false });

      if (storyError) {
        setMessage("Unable to load online stories: " + storyError.message);
        setLoaded(true);
        return;
      }

      const cloudStories = storyRows ?? [];
      const cloudIds = cloudStories.map((story) => story.id);

      let chapterRows: any[] = [];
      let likeRows: any[] = [];
      let bookmarkRows: any[] = [];
      let commentRows: any[] = [];

      if (cloudIds.length > 0) {
        const [
          chaptersResult,
          likesResult,
          bookmarksResult,
          commentsResult,
        ] = await Promise.all([
          supabase.from("chapters").select("*").in("story_id", cloudIds),
          supabase.from("story_likes").select("story_id,user_id").in("story_id", cloudIds),
          currentUser
            ? supabase
                .from("story_bookmarks")
                .select("story_id")
                .eq("user_id", currentUser.id)
            : Promise.resolve({ data: [], error: null }),
          supabase
            .from("story_comments")
            .select("id,story_id,user_id,content,created_at")
            .in("story_id", cloudIds)
            .order("created_at", { ascending: true }),
        ]);

        if (chaptersResult.error) {
          setMessage("Unable to load chapters: " + chaptersResult.error.message);
        } else {
          chapterRows = chaptersResult.data ?? [];
        }

        if (likesResult.error) {
          setMessage("Unable to load likes: " + likesResult.error.message);
        } else {
          likeRows = likesResult.data ?? [];
        }

        if (bookmarksResult.error) {
          setMessage("Unable to load saved stories: " + bookmarksResult.error.message);
        } else {
          bookmarkRows = bookmarksResult.data ?? [];
        }

        if (commentsResult.error) {
          setMessage("Unable to load comments: " + commentsResult.error.message);
        } else {
          commentRows = commentsResult.data ?? [];
        }
      }

      const mappedStories: Story[] = cloudStories.map((story: any) => {
        const storyChapters = chapterRows
          .filter((chapter) => chapter.story_id === story.id)
          .sort((a, b) => a.chapter_number - b.chapter_number)
          .map((chapter) => ({
            id: chapter.id,
            title: chapter.title,
            content: chapter.content,
            chapter_number: chapter.chapter_number,
          }));

        const metadata = story.user_id === currentUser?.id
          ? currentUser?.user_metadata
          : null;

        const author =
          metadata?.full_name ||
          metadata?.name ||
          (story.user_id === currentUser?.id ? "You" : "LADYLIBERTY Author");

        return {
          id: story.id,
          title: story.title,
          author,
          genre: story.genre || "Fiction",
          description: story.synopsis || "",
          cover: story.cover_url || defaultCover,
          chapters: storyChapters,
          likes: likeRows.filter((like) => like.story_id === story.id).length,
          published: story.is_published,
          updated: story.created_at
            ? new Date(story.created_at).toLocaleDateString()
            : "Recently updated",
          user_id: story.user_id,
        };
      });

      setStories([...mappedStories, ...initialStories]);

      setBookmarks(
        bookmarkRows.map((bookmark: any) => bookmark.story_id)
      );

      setLikedStories(
        likeRows
          .filter((like: any) => like.user_id === currentUser?.id)
          .map((like: any) => like.story_id)
      );

      setComments(
        commentRows.map((comment: any) => ({
          id: comment.id,
          storyId: comment.story_id,
          text: comment.content,
          author:
            comment.user_id === currentUser?.id
              ? "You"
              : "Reader",
        }))
      );

      setLoaded(true);
    }

    loadStories();
  }, []);

  const currentStory = stories.find(
    (story) => story.id === selectedStory
  );

  const visibleStories = stories.filter((story) => {
    const matchesSearch =
      `${story.title} ${story.author} ${story.description}`
        .toLowerCase()
        .includes(search.toLowerCase());

    const matchesGenre = genre === "All" || story.genre === genre;

    const matchesView =
      view === "My Stories"
        ? story.user_id === userId && !story.isSample
        : view === "Discover"
          ? story.published
          : view === "My Library"
            ? bookmarks.includes(story.id)
            : story.published;

    return matchesSearch && matchesGenre && matchesView;
  });

  function openStory(id: string) {
    setSelectedStory(id);
    setChapterIndex(0);
    setView("Reading");
    setMessage("");
  }

  async function toggleBookmark(id: string) {
    if (!userId) {
      setMessage("Please sign in to save stories to your library.");
      return;
    }

    if (id.startsWith("sample-")) {
      setBookmarks((old) =>
        old.includes(id)
          ? old.filter((item) => item !== id)
          : [...old, id]
      );
      return;
    }

    const alreadySaved = bookmarks.includes(id);

    if (alreadySaved) {
      const { error } = await supabase
        .from("story_bookmarks")
        .delete()
        .eq("story_id", id)
        .eq("user_id", userId);

      if (error) {
        setMessage("Unable to remove bookmark: " + error.message);
        return;
      }

      setBookmarks((old) => old.filter((item) => item !== id));
    } else {
      const { error } = await supabase
        .from("story_bookmarks")
        .insert({ story_id: id, user_id: userId });

      if (error) {
        setMessage("Unable to save story: " + error.message);
        return;
      }

      setBookmarks((old) => [...old, id]);
    }
  }

  async function toggleLike(id: string) {
    if (!userId) {
      setMessage("Please sign in to like stories.");
      return;
    }

    if (id.startsWith("sample-")) {
      setMessage("Likes are available on stories published by users.");
      return;
    }

    const alreadyLiked = likedStories.includes(id);

    if (alreadyLiked) {
      const { error } = await supabase
        .from("story_likes")
        .delete()
        .eq("story_id", id)
        .eq("user_id", userId);

      if (error) {
        setMessage("Unable to remove like: " + error.message);
        return;
      }

      setLikedStories((old) => old.filter((item) => item !== id));
      setStories((old) =>
        old.map((story) =>
          story.id === id
            ? { ...story, likes: Math.max(0, story.likes - 1) }
            : story
        )
      );
    } else {
      const { error } = await supabase
        .from("story_likes")
        .insert({ story_id: id, user_id: userId });

      if (error) {
        setMessage("Unable to like story: " + error.message);
        return;
      }

      setLikedStories((old) => [...old, id]);
      setStories((old) =>
        old.map((story) =>
          story.id === id ? { ...story, likes: story.likes + 1 } : story
        )
      );
    }
  }

  async function uploadCover(file: File) {
    if (!userId) {
      throw new Error("Please sign in before uploading a cover.");
    }

    if (!file.type.startsWith("image/")) {
      throw new Error("Please choose an image file.");
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Cover image must be 5 MB or smaller.");
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const filePath = `${userId}/${crypto.randomUUID()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from("story-covers")
      .upload(filePath, file, { cacheControl: "3600", upsert: false });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from("story-covers")
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  function chooseCover(file: File | null) {
    setCoverFile(file);
    if (file) {
      setCoverPreview(URL.createObjectURL(file));
      setStoryCover("");
    } else {
      setCoverPreview("");
    }
  }

  function beginEditStory(story: Story) {
    setEditingStory(story.id);
    setStoryTitle(story.title);
    setStoryGenre(story.genre);
    setStoryDescription(story.description);
    setStoryCover(story.cover);
    setCoverFile(null);
    setCoverPreview(story.cover);
    setChapterTitle("");
    setChapterContent("");
    setMessage("");
    setView("Writing");
  }  async function saveStoryDetails() {
    if (!editingStory || !userId) return;

    if (!storyTitle.trim() || !storyDescription.trim()) {
      setMessage("Please enter a story title and synopsis.");
      return;
    }

    const story = stories.find((item) => item.id === editingStory);
    if (!story || story.user_id !== userId) {
      setMessage("You can only edit your own stories.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      let coverUrl = storyCover || story.cover || defaultCover;
      if (coverFile) {
        coverUrl = await uploadCover(coverFile);
      }

      const { error } = await supabase
        .from("stories")
        .update({
          title: storyTitle.trim(),
          genre: storyGenre,
          synopsis: storyDescription.trim(),
          cover_url: coverUrl,
        })
        .eq("id", editingStory)
        .eq("user_id", userId);

      if (error) throw error;

      setStories((old) =>
        old.map((item) =>
          item.id === editingStory
            ? {
                ...item,
                title: storyTitle.trim(),
                genre: storyGenre,
                description: storyDescription.trim(),
                cover: coverUrl,
              }
            : item
        )
      );
      setStoryCover(coverUrl);
      setCoverFile(null);
      setCoverPreview(coverUrl);
      setMessage("Story details updated successfully.");
    } catch (error) {
      setMessage(
        "Unable to update story: " +
          (error instanceof Error ? error.message : "Unknown error")
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteStory(story: Story) {
    if (!userId || story.user_id !== userId) {
      setMessage("You can only delete your own stories.");
      return;
    }

    const confirmed = window.confirm(
      `Delete "${story.title}" permanently? This action cannot be undone.`
    );
    if (!confirmed) return;

    setSaving(true);
    setMessage("");

    const { error } = await supabase
      .from("stories")
      .delete()
      .eq("id", story.id)
      .eq("user_id", userId);

    setSaving(false);

    if (error) {
      setMessage("Unable to delete story: " + error.message);
      return;
    }

    setStories((old) => old.filter((item) => item.id !== story.id));
    setComments((old) => old.filter((item) => item.storyId !== story.id));
    setBookmarks((old) => old.filter((id) => id !== story.id));
    setLikedStories((old) => old.filter((id) => id !== story.id));
    if (selectedStory === story.id) setSelectedStory(null);
    if (editingStory === story.id) {
      setEditingStory(null);
      setView("My Stories");
    }
    setMessage("Story deleted successfully.");
  }

  async function createStory() {
    if (!userId) {
      setMessage("Please sign in before creating a story.");
      return;
    }

    if (!storyTitle.trim() || !storyDescription.trim()) {
      setMessage("Please enter a story title and synopsis.");
      return;
    }

    setSaving(true);
    setMessage("");

    let coverUrl = storyCover.trim() || defaultCover;

    try {
      if (coverFile) {
        coverUrl = await uploadCover(coverFile);
      }

      const { data, error } = await supabase
        .from("stories")
        .insert({
          user_id: userId,
          title: storyTitle.trim(),
          genre: storyGenre,
          synopsis: storyDescription.trim(),
          cover_url: coverUrl,
          is_published: false,
        })
        .select()
        .single();

      if (error) throw error;

      const newStory: Story = {
        id: data.id,
        title: data.title,
        author: "You",
        genre: data.genre,
        description: data.synopsis,
        cover: data.cover_url || defaultCover,
        chapters: [],
        likes: 0,
        published: false,
        updated: "Just now",
        user_id: userId,
      };

      setStories((old) => [newStory, ...old]);
      setEditingStory(newStory.id);
      setStoryTitle(newStory.title);
      setStoryGenre(newStory.genre);
      setStoryDescription(newStory.description);
      setStoryCover(newStory.cover);
      setCoverFile(null);
      setCoverPreview(newStory.cover);
      setChapterTitle("");
      setChapterContent("");
      setView("Writing");
      setMessage("Your story has been saved as a draft.");
    } catch (error) {
      setMessage(
        "Unable to create story: " +
          (error instanceof Error ? error.message : "Unknown error")
      );
    } finally {
      setSaving(false);
    }

  }
  async function addChapter() {
    if (!editingStory || !chapterTitle.trim() || !chapterContent.trim()) {
      setMessage("Please enter a chapter title and content.");
      return;
    }

    if (editingStory.startsWith("sample-")) {
      setMessage("Sample stories cannot be edited.");
      return;
    }

    const story = stories.find((item) => item.id === editingStory);

    if (!story || story.user_id !== userId) {
      setMessage("You can only edit your own stories.");
      return;
    }

    setSaving(true);
    setMessage("");

    const nextChapterNumber = story.chapters.length + 1;

    const { data, error } = await supabase
      .from("chapters")
      .insert({
        story_id: editingStory,
        title: chapterTitle.trim(),
        content: chapterContent.trim(),
        chapter_number: nextChapterNumber,
      })
      .select()
      .single();

    setSaving(false);

    if (error) {
      setMessage("Unable to save chapter: " + error.message);
      return;
    }

    const newChapter: Chapter = {
      id: data.id,
      title: data.title,
      content: data.content,
      chapter_number: data.chapter_number,
    };

    setStories((old) =>
      old.map((item) =>
        item.id === editingStory
          ? {
              ...item,
              chapters: [...item.chapters, newChapter],
              updated: "Just now",
            }
          : item
      )
    );

    setChapterTitle("");
    setChapterContent("");
    setMessage("Chapter saved successfully.");
  }

  async function publishStory(id: string) {
    const story = stories.find((item) => item.id === id);

    if (!story || story.chapters.length === 0) {
      setMessage("Add at least one chapter before publishing.");
      return;
    }

    if (story.user_id !== userId) {
      setMessage("You can only publish your own stories.");
      return;
    }

    setSaving(true);

    const { error } = await supabase
      .from("stories")
      .update({ is_published: true })
      .eq("id", id)
      .eq("user_id", userId);

    setSaving(false);

    if (error) {
      setMessage("Unable to publish story: " + error.message);
      return;
    }

    setStories((old) =>
      old.map((item) =>
        item.id === id ? { ...item, published: true } : item
      )
    );

    setMessage("Your story is now published!");
  }

  async function addComment() {
    if (!commentInput.trim() || !currentStory) return;

    if (!userId) {
      setMessage("Please sign in to post a comment.");
      return;
    }

    if (currentStory.id.startsWith("sample-")) {
      setMessage("Comments are available on stories published by users.");
      return;
    }

    const { data, error } = await supabase
      .from("story_comments")
      .insert({
        story_id: currentStory.id,
        user_id: userId,
        content: commentInput.trim(),
      })
      .select()
      .single();

    if (error) {
      setMessage("Unable to post comment: " + error.message);
      return;
    }

    setComments((old) => [
      ...old,
      {
        id: data.id,
        storyId: data.story_id,
        text: data.content,
        author: "You",
      },
    ]);

    setCommentInput("");
    setMessage("Comment posted.");
  }

  function startWriting() {
    setEditingStory(null);
    setStoryTitle("");
    setStoryDescription("");
    setStoryCover("");
    setCoverFile(null);
    setCoverPreview("");
    setChapterTitle("");
    setChapterContent("");
    setMessage("");
    setView("Writing");
  }

  if (!loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#100d18] text-purple-200">
        Loading your Stories Workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#100d18] text-[#f5f0ff]">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#100d18]/95 px-5 py-4 backdrop-blur-xl md:px-9">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-wide text-violet-200">
              LADYLIBERTY <span className="text-violet-400">Stories</span>
            </h1>
            <p className="text-[10px] uppercase tracking-[0.3em] text-gray-500">
              Read. Write. Belong.
            </p>
          </div>

          <button
            onClick={startWriting}
            className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold hover:bg-violet-500"
          >
            + Write a Story
          </button>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl md:grid-cols-[220px_1fr]">
        <aside className="border-b border-white/10 p-5 md:min-h-screen md:border-b-0 md:border-r">
          <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.25em] text-gray-500">
            Your Space
          </p>

          <div className="space-y-2">
            {["Discover", "My Library", "My Stories", "Writing"].map((item) => (
              <button
                key={item}
                onClick={() => {
                  setSelectedStory(null);
                  setView(item);
                  setGenre("All");
                  setMessage("");
                }}
                className={`w-full rounded-xl px-4 py-3 text-left text-sm ${
                  view === item
                    ? "bg-violet-500/20 text-violet-200"
                    : "text-gray-400 hover:bg-white/5"
                }`}
              >
                {item === "Discover" && "⌕ "}
                {item === "My Library" && "♡ "}
                {item === "My Stories" && "▤ "}
                {item === "Writing" && "✎ "}
                {item}
              </button>
            ))}
          </div>

          <div className="my-6 border-t border-white/10" />
                    <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.25em] text-gray-500">
            Genres
          </p>

          <div className="flex flex-wrap gap-2 md:flex-col">
            {genres.map((item) => (
              <button
                key={item}
                onClick={() => {
                  setGenre(item);
                  setView("Discover");
                  setSelectedStory(null);
                }}
                className={`rounded-lg px-3 py-2 text-left text-xs ${
                  genre === item && view === "Discover"
                    ? "bg-violet-600 text-white"
                    : "text-gray-400 hover:bg-white/5"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </aside>

        <main className="min-w-0 p-5 md:p-9">
          {message && (
            <div className="mb-6 rounded-xl border border-violet-400/20 bg-violet-500/10 p-4 text-sm text-violet-200">
              {message}
              <button
                onClick={() => setMessage("")}
                className="ml-3 text-violet-400"
              >
                ✕
              </button>
            </div>
          )}

          {view === "Discover" && (
            <>
              <div className="mb-9">
                <p className="mb-2 text-xs uppercase tracking-[0.3em] text-violet-300">
                  A world of stories awaits
                </p>
                <h2 className="text-3xl font-bold md:text-5xl">
                  Discover your <span className="text-violet-400">next story.</span>
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-7 text-gray-400">
                  Explore stories, discover new authors, and find a world worth getting lost in.
                </p>
              </div>

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search stories, authors, or keywords..."
                className="mb-8 w-full rounded-xl border border-white/10 bg-white/[0.04] px-5 py-4 text-sm outline-none focus:border-violet-400"
              />

              {visibleStories.length > 0 && (
                <div className="mb-10">
                  <p className="mb-4 text-xs font-semibold uppercase tracking-[0.25em] text-violet-300">
                    Featured Story
                  </p>

                  {visibleStories.slice(0, 1).map((story) => (
                    <div
                      key={story.id}
                      className="grid overflow-hidden rounded-2xl border border-white/10 bg-[#1a1425] md:grid-cols-[180px_1fr]"
                    >
                      <img
                        src={story.cover}
                        alt={story.title}
                        className="h-56 w-full object-cover md:h-full"
                      />

                      <div className="flex flex-col justify-center p-6 md:p-9">
                        <p className="text-xs uppercase tracking-widest text-violet-300">
                          {story.genre} · Featured
                        </p>
                        <h3 className="mt-3 text-2xl font-bold">{story.title}</h3>
                        <p className="mt-2 text-xs text-gray-500">
                          by {story.author}
                        </p>
                        <p className="mt-4 line-clamp-3 text-sm leading-7 text-gray-400">
                          {story.description}
                        </p>
                        <button
                          onClick={() => openStory(story.id)}
                          className="mt-6 w-fit rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold hover:bg-violet-500"
                        >
                          Start Reading →
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-xl font-semibold">Explore Stories</h3>
                <span className="text-xs text-gray-500">
                  {visibleStories.length} stories
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                {visibleStories.map((story) => (
                  <div
                    key={story.id}
                    className="overflow-hidden rounded-xl border border-white/10 bg-[#1a1425]"
                  >
                    <button
                      onClick={() => openStory(story.id)}
                      className="w-full text-left"
                    >
                      <img
                        src={story.cover}
                        alt={story.title}
                        className="h-48 w-full object-cover transition hover:opacity-80"
                      />
                      <div className="p-4">
                        <p className="text-[10px] uppercase tracking-widest text-violet-300">
                          {story.genre}
                        </p>
                        <h4 className="mt-2 line-clamp-2 text-sm font-semibold">
                          {story.title}
                        </h4>
                        <p className="mt-2 text-xs text-gray-500">
                          by {story.author}
                        </p>
                        <p className="mt-3 line-clamp-2 text-xs leading-5 text-gray-400">
                          {story.description}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-gray-400">
                      <span>♡ {story.likes}</span>
                      <button
                        onClick={() => toggleBookmark(story.id)}
                        className="text-violet-300"
                      >
                        {bookmarks.includes(story.id) ? "♥ Saved" : "＋ Save"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {visibleStories.length === 0 && (
                <p className="py-16 text-center text-sm text-gray-500">
                  No stories found. Try another search or genre.
                </p>
              )}
            </>
          )}          {view === "Reading" && currentStory && (
            <div className="mx-auto max-w-3xl">
              <button
                onClick={() => setView("Discover")}
                className="mb-8 text-sm text-violet-300"
              >
                ← Back to Stories
              </button>

              <div className="mb-8 grid gap-6 sm:grid-cols-[150px_1fr]">
                <img
                  src={currentStory.cover}
                  alt={currentStory.title}
                  className="h-52 w-full rounded-xl object-cover"
                />

                <div>
                  <p className="text-xs uppercase tracking-widest text-violet-300">
                    {currentStory.genre}
                  </p>
                  <h2 className="mt-3 text-3xl font-bold">
                    {currentStory.title}
                  </h2>
                  <p className="mt-2 text-sm text-gray-500">
                    by {currentStory.author}
                  </p>
                  <p className="mt-4 text-sm leading-7 text-gray-400">
                    {currentStory.description}
                  </p>

                  <div className="mt-5 flex flex-wrap gap-3">
                    <button
                      onClick={() => toggleLike(currentStory.id)}
                      className="rounded-lg border border-white/10 px-4 py-2 text-sm text-violet-300"
                    >
                      {likedStories.includes(currentStory.id) ? "♥ Liked" : "♡ Like"} · {currentStory.likes}
                    </button>

                    <button
                      onClick={() => toggleBookmark(currentStory.id)}
                      className="rounded-lg border border-white/10 px-4 py-2 text-sm text-violet-300"
                    >
                      {bookmarks.includes(currentStory.id) ? "♥ Saved" : "＋ Add to Library"}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mb-8 rounded-xl border border-white/10 bg-[#1a1425] p-5">
                <h3 className="mb-4 font-semibold">Table of Contents</h3>

                {currentStory.chapters.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    This story has no chapters yet.
                  </p>
                ) : (
                  currentStory.chapters.map((chapter, index) => (
                    <button
                      key={chapter.id}
                      onClick={() => setChapterIndex(index)}
                      className={`block w-full border-b border-white/5 px-2 py-3 text-left text-sm ${
                        chapterIndex === index
                          ? "text-violet-300"
                          : "text-gray-400"
                      }`}
                    >
                      Chapter {index + 1}: {chapter.title}
                    </button>
                  ))
                )}
              </div>

              {currentStory.chapters.length > 0 && (
                <article className="rounded-xl border border-white/10 bg-[#1a1425] p-6 md:p-10">
                  <p className="mb-4 text-xs uppercase tracking-widest text-violet-300">
                    Chapter {chapterIndex + 1}
                  </p>
                  <h3 className="mb-9 text-2xl font-semibold">
                    {currentStory.chapters[chapterIndex]?.title}
                  </h3>

                  <p className="whitespace-pre-wrap text-base leading-9 text-gray-300">
                    {currentStory.chapters[chapterIndex]?.content}
                  </p>

                  <div className="mt-12 flex items-center justify-between border-t border-white/10 pt-6">
                    <button
                      disabled={chapterIndex === 0}
                      onClick={() => setChapterIndex((old) => old - 1)}
                      className="text-sm text-violet-300 disabled:opacity-30"
                    >
                      ← Previous
                    </button>

                    <button
                      disabled={chapterIndex >= currentStory.chapters.length - 1}
                      onClick={() => setChapterIndex((old) => old + 1)}
                      className="text-sm text-violet-300 disabled:opacity-30"
                    >
                      Next Chapter →
                    </button>
                  </div>
                </article>
              )}

              <div className="mt-10 rounded-xl border border-white/10 bg-[#1a1425] p-5">
                <h3 className="mb-4 font-semibold">Chapter Comments</h3>

                <div className="mb-4 space-y-3">
                  {comments
                    .filter((comment) => comment.storyId === currentStory.id)
                    .map((comment) => (
                      <div
                        key={comment.id}
                        className="rounded-lg bg-white/[0.04] p-3 text-sm text-gray-300"
                      >
                        <p className="mb-1 text-xs text-violet-300">
                          {comment.author}
                        </p>
                        {comment.text}
                      </div>
                    ))}

                  {comments.filter(
                    (comment) => comment.storyId === currentStory.id
                  ).length === 0 && (
                    <p className="text-xs text-gray-500">
                      Be the first to comment.
                    </p>
                  )}
                </div>

                <textarea
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Share your thoughts..."
                  className="min-h-24 w-full rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm outline-none focus:border-violet-400"
                />

                <button
                  onClick={addComment}
                  className="mt-3 rounded-lg bg-violet-600 px-5 py-2 text-sm font-semibold"
                >
                  Post Comment
                </button>
              </div>
            </div>
          )}

          {view === "Writing" && (
            <div className="mx-auto max-w-3xl">
              <p className="mb-2 text-xs uppercase tracking-widest text-violet-300">
                Writing Studio
              </p>
              <h2 className="mb-8 text-3xl font-bold">Create your story.</h2>

              {!editingStory ? (
                <div className="rounded-2xl border border-white/10 bg-[#1a1425] p-6">
                  <label className="mb-2 block text-xs text-gray-400">
                    Story Title
                  </label>
                  <input
                    value={storyTitle}
                    onChange={(e) => setStoryTitle(e.target.value)}
                    placeholder="Give your story a title..."
                    className="mb-5 w-full rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm outline-none focus:border-violet-400"
                  />

                  <label className="mb-2 block text-xs text-gray-400">
                    Genre
                  </label>
                  <select
                    value={storyGenre}
                    onChange={(e) => setStoryGenre(e.target.value)}
                    className="mb-5 w-full rounded-xl border border-white/10 bg-[#211a30] p-4 text-sm text-white"
                  >
                    {genres.filter((item) => item !== "All").map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>

                  <label className="mb-2 block text-xs text-gray-400">
                    Synopsis
                  </label>
                  <textarea
                    value={storyDescription}
                    onChange={(e) => setStoryDescription(e.target.value)}
                    placeholder="Tell readers what your story is about..."
                    className="mb-5 min-h-32 w-full rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm outline-none focus:border-violet-400"
                  />

                  <label className="mb-2 block text-xs text-gray-400">
                    Book Cover (optional)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => chooseCover(e.target.files?.[0] ?? null)}
                    className="mb-3 block w-full rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm text-gray-300 file:mr-4 file:rounded-lg file:border-0 file:bg-violet-600 file:px-4 file:py-2 file:text-sm file:text-white"
                  />
                  <p className="mb-4 text-xs text-gray-500">
                    Upload JPG, PNG, or another image format. Maximum file size: 5 MB.
                  </p>
                  {(coverPreview || storyCover) && (
                    <div className="mb-6">
                      <img
                        src={coverPreview || storyCover}
                        alt="Story cover preview"
                        className="h-56 w-40 rounded-xl border border-white/10 object-cover"
                      />
                    </div>
                  )}

                  <button
                    onClick={createStory}
                    disabled={saving}
                    className="rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Create Story →"}
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-[#1a1425] p-6">
                  <div className="mb-6 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-violet-300">
                        Writing your story
                      </p>
                      <h3 className="mt-1 text-xl font-semibold">
                        {stories.find((story) => story.id === editingStory)?.title}
                      </h3>
                    </div>
                    <button
                      onClick={() => {
                        setEditingStory(null);
                        setView("My Stories");
                      }}
                      className="text-xs text-gray-400"
                    >
                      Close
                    </button>
                  </div>

                  <div className="mb-8 rounded-xl border border-violet-400/20 bg-white/[0.03] p-5">
                    <h4 className="mb-5 font-semibold text-violet-200">
                      Edit Story Details
                    </h4>

                    <label className="mb-2 block text-xs text-gray-400">
                      Story Title
                    </label>
                    <input
                      value={storyTitle}
                      onChange={(e) => setStoryTitle(e.target.value)}
                      className="mb-4 w-full rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm outline-none focus:border-violet-400"
                    />

                    <label className="mb-2 block text-xs text-gray-400">
                      Genre
                    </label>
                    <select
                      value={storyGenre}
                      onChange={(e) => setStoryGenre(e.target.value)}
                      className="mb-4 w-full rounded-xl border border-white/10 bg-[#211a30] p-4 text-sm text-white"
                    >
                      {genres.filter((item) => item !== "All").map((item) => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>

                    <label className="mb-2 block text-xs text-gray-400">
                      Synopsis
                    </label>
                    <textarea
                      value={storyDescription}
                      onChange={(e) => setStoryDescription(e.target.value)}
                      className="mb-4 min-h-28 w-full rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm outline-none focus:border-violet-400"
                    />

                    <label className="mb-2 block text-xs text-gray-400">
                      Replace Book Cover
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => chooseCover(e.target.files?.[0] ?? null)}
                      className="mb-3 block w-full rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm text-gray-300 file:mr-4 file:rounded-lg file:border-0 file:bg-violet-600 file:px-4 file:py-2 file:text-sm file:text-white"
                    />
                    <p className="mb-4 text-xs text-gray-500">
                      Choose a new image to replace the current cover. Maximum 5 MB.
                    </p>
                    {(coverPreview || storyCover) && (
                      <img
                        src={coverPreview || storyCover}
                        alt="Story cover preview"
                        className="mb-5 h-56 w-40 rounded-xl border border-white/10 object-cover"
                      />
                    )}

                    <button
                      onClick={saveStoryDetails}
                      disabled={saving}
                      className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold hover:bg-violet-500 disabled:opacity-50"
                    >
                      {saving ? "Saving..." : "Save Story Details"}
                    </button>
                  </div>

                  <label className="mb-2 block text-xs text-gray-400">
                    Chapter Title
                  </label>
                  <input
                    value={chapterTitle}
                    onChange={(e) => setChapterTitle(e.target.value)}
                    placeholder="Chapter One: The Beginning"
                    className="mb-5 w-full rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm outline-none focus:border-violet-400"
                  />

                  <label className="mb-2 block text-xs text-gray-400">
                    Chapter Content
                  </label>
                  <textarea
                    value={chapterContent}
                    onChange={(e) => setChapterContent(e.target.value)}
                    placeholder="Start writing your chapter..."
                    className="min-h-[350px] w-full rounded-xl border border-white/10 bg-white/[0.04] p-5 text-sm leading-8 outline-none focus:border-violet-400"
                  />

                  <button
                    onClick={addChapter}
                    disabled={saving}
                    className="mt-5 rounded-xl border border-violet-400/30 px-5 py-3 text-sm text-violet-300 hover:bg-violet-500/10 disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "+ Save Chapter"}
                  </button>

                  <div className="my-6 border-t border-white/10" />

                  <p className="mb-4 text-xs text-gray-400">
                    Saved chapters:{" "}
                    {stories.find((story) => story.id === editingStory)?.chapters.length || 0}
                  </p>

                  <button
                    onClick={() => publishStory(editingStory)}
                    disabled={
                      saving ||
                      (stories.find((story) => story.id === editingStory)?.chapters.length || 0) === 0
                    }
                    className="rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {saving ? "Publishing..." : "Publish Story"}
                  </button>
                </div>
              )}
            </div>
          )}

          {view === "My Library" && (
            <>
              <h2 className="mb-2 text-3xl font-bold">My Library</h2>
              <p className="mb-8 text-sm text-gray-400">
                Your saved stories, all in one place.
              </p>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                {visibleStories.map((story) => (
                  <button
                    key={story.id}
                    onClick={() => openStory(story.id)}
                    className="overflow-hidden rounded-xl border border-white/10 bg-[#1a1425] text-left"
                  >
                    <img
                      src={story.cover}
                      alt={story.title}
                      className="h-48 w-full object-cover"
                    />
                    <div className="p-4">
                      <p className="text-xs text-violet-300">{story.genre}</p>
                      <h3 className="mt-2 text-sm font-semibold">{story.title}</h3>
                      <p className="mt-2 text-xs text-gray-500">{story.author}</p>
                    </div>
                  </button>
                ))}
              </div>

              {visibleStories.length === 0 && (
                <p className="py-16 text-center text-sm text-gray-500">
                  Your library is empty. Save a story from Discover.
                </p>
              )}
            </>
          )}

          {view === "My Stories" && (
            <>
              <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-3xl font-bold">My Stories</h2>
                  <p className="mt-2 text-sm text-gray-400">
                    Your published stories and drafts.
                  </p>
                </div>
                <button
                  onClick={startWriting}
                  className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold"
                >
                  + New Story
                </button>
              </div>

              <div className="space-y-3">
                {stories
                  .filter((story) => story.user_id === userId && !story.isSample)
                  .map((story) => (
                    <div
                      key={story.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#1a1425] p-4"
                    >
                      <div>
                        <h3 className="font-semibold">{story.title}</h3>
                        <p className="mt-1 text-xs text-gray-500">
                          {story.genre} · {story.chapters.length} chapters ·{" "}
                          {story.published ? "Published" : "Draft"}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => beginEditStory(story)}
                          className="rounded-lg border border-violet-400/30 px-4 py-2 text-xs text-violet-300"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => {
                            setEditingStory(story.id);
                            setStoryTitle(story.title);
                            setStoryGenre(story.genre);
                            setStoryDescription(story.description);
                            setStoryCover(story.cover);
                            setCoverFile(null);
                            setCoverPreview(story.cover);
                            setView("Writing");
                          }}
                          className="rounded-lg border border-white/10 px-4 py-2 text-xs text-gray-300"
                        >
                          Write Chapters
                        </button>
                        <button
                          onClick={() => deleteStory(story)}
                          disabled={saving}
                          className="rounded-lg border border-red-400/30 px-4 py-2 text-xs text-red-300 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}

                {stories.filter(
                  (story) => story.user_id === userId && !story.isSample
                ).length === 0 && (
                  <p className="py-16 text-center text-sm text-gray-500">
                    You haven't created a story yet.
                  </p>
                )}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
