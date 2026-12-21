"use client";

import { MediaTagType } from "@/db/mediaTags";
import PasswordGate from "@/components/PasswordGate";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const PhotoGrid = dynamic(() => import("./PhotoGrid"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center p-8">
      <div>Galéria betöltése...</div>
    </div>
  ),
});

const mediaTagTypes: Set<string> = new Set([
  "year",
  "event_main",
  "event_part",
  "madeBy",
  "person",
]);

function isMediaTagType(value: unknown): value is MediaTagType {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    "tag_name" in value &&
    typeof value.tag_name === "string" &&
    "tag_type" in value &&
    typeof value.tag_type === "string" &&
    mediaTagTypes.has(value.tag_type)
  );
}

function isMediaTagArray(value: unknown): value is MediaTagType[] {
  return Array.isArray(value) && value.every(isMediaTagType);
}

interface GalleryWrapperProps {
  requiredTag?: string;
  initialTags?: string[];
  requiredTags?: string[];
  initialAuthenticated?: boolean;
  skipAuth?: boolean;
  authEndpoint?: string;
  title?: string;
  description?: string;
  language?: "en" | "hu";
}

const GalleryWrapper = ({
  requiredTag,
  initialTags = [],
  requiredTags = [],
  initialAuthenticated = false,
  skipAuth = false,
  authEndpoint,
  title = "Eötvös Média - Gallery",
  description = "",
  language = "hu",
}: GalleryWrapperProps) => {
  const isSubgallery = Boolean(authEndpoint);
  const [availableTags, setAvailableTags] = useState<MediaTagType[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>(initialTags);
  const [searchQuery, setSearchQuery] = useState("");
  const [isTagMenuOpen, setIsTagMenuOpen] = useState(false);
  const requiredTagsKey = JSON.stringify(requiredTags);

  // fetch navigation-tags
  useEffect(() => {
    if (isSubgallery) return;

    const controller = new AbortController();
    const params = new URLSearchParams();
    if (requiredTag) params.append("requiredTags", requiredTag);
    selectedTags.forEach((tag) => params.append("requiredTags", tag));

    void (async () => {
      try {
        const response = await fetch(
          `/api/media/navigation-tags?${params.toString()}`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(`Tag lookup failed with status ${response.status}`);
        }

        const data: unknown = await response.json();
        if (!isMediaTagArray(data)) {
          throw new Error("Invalid response from navigation tags");
        }
        setAvailableTags(data);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("Error fetching navigation tags:", error);
      }
    })();

    return () => controller.abort();
  }, [isSubgallery, requiredTag, selectedTags]);

  useEffect(() => {
    if (!isSubgallery) return;

    const controller = new AbortController();
    const configuredRequiredTags: string[] = JSON.parse(requiredTagsKey);

    const fetchRelevantTags = async () => {
      try {
        const response = await fetch("/api/getAllRelevantTagsForRequiredTags", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            module: "mediaTags",
          },
          body: JSON.stringify({ requiredTags: configuredRequiredTags }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Tag lookup failed with status ${response.status}`);
        }

        const data: unknown = await response.json();
        if (!isMediaTagArray(data)) {
          throw new Error("Invalid response from relevant tags");
        }
        setAvailableTags(data);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("Error fetching relevant tags:", error);
      }
    };

    void fetchRelevantTags();
    globalThis.addEventListener(
      "password-gate-authenticated",
      fetchRelevantTags,
    );

    return () => {
      controller.abort();
      globalThis.removeEventListener(
        "password-gate-authenticated",
        fetchRelevantTags,
      );
    };
  }, [isSubgallery, requiredTagsKey]);

  useEffect(() => {
    if (isSubgallery) return;

    const path = selectedTags.length
      ? `/media/${selectedTags.map((tag) => encodeURIComponent(tag)).join(",")}`
      : "/media";
    window.history.replaceState(null, "", path);
  }, [isSubgallery, selectedTags]);

  const selectedTagNames = new Set([
    ...selectedTags,
    ...(requiredTag ? [requiredTag] : []),
  ]);
  const tagsNotSelected = availableTags.filter(
    (tag) => !selectedTagNames.has(tag.tag_name),
  );
  const selectedTagsWithTypes = availableTags.filter((tag) =>
    selectedTagNames.has(tag.tag_name),
  );

  let candidateTags = tagsNotSelected;
  if (!isSubgallery) {
    candidateTags = [];
    if (!selectedTagsWithTypes.some((tag) => tag.tag_type === "year")) {
      candidateTags.push(
        ...tagsNotSelected.filter((tag) => tag.tag_type === "year"),
      );
    } else {
      candidateTags.push(
        ...tagsNotSelected.filter((tag) => tag.tag_type === "event_main"),
      );
    }

    if (selectedTagsWithTypes.some((tag) => tag.tag_type === "event_main")) {
      candidateTags.push(
        ...tagsNotSelected.filter((tag) => tag.tag_type === "event_part"),
      );
    }
  } else {
    candidateTags = availableTags;
  }

  const search = searchQuery.trim().toLowerCase();
  const filteredTags = candidateTags.filter(
    (tag) => !search || tag.tag_name.toLowerCase().includes(search),
  );

  const toggleTag = (tagName: string) => {
    setSelectedTags((previousTags) => {
      if (previousTags.includes(tagName)) {
        return previousTags.filter((tag) => tag !== tagName);
      }
      if (!isSubgallery && previousTags.length >= 3) return previousTags;
      return [...previousTags, tagName];
    });
  };

  const clearAllTags = () => {
    setSelectedTags([]);
    setSearchQuery("");
  };

  const gallery = (
    <div className={isSubgallery ? "py-8" : "pb-8"}>
      <div
        className={
          isSubgallery
            ? "mb-6 text-center"
            : "mb-4 flex items-center justify-between"
        }
      >
        <h1
          className={
            isSubgallery ? "text-3xl font-bold" : "pt-2 text-2xl font-bold"
          }
        >
          {title}
        </h1>
      </div>

      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsTagMenuOpen(!isTagMenuOpen)}
            className="flex items-center gap-2 rounded-lg bg-selfprimary-100 px-4 py-2 text-selfprimary-700 transition hover:bg-selfprimary-200"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
              />
            </svg>
            {language === "hu" ? "Szűrés címke alapján" : "Filter by tag"}
            {selectedTags.length > 0 && (
              <span className="ml-1 rounded-full bg-selfprimary-600 px-2 py-0.5 text-xs text-white">
                {selectedTags.length}
              </span>
            )}
          </button>

          {selectedTags.map((tag) => (
            <span
              key={tag}
              className="flex items-center gap-1 rounded-full bg-selfprimary-600 px-3 py-1 text-sm text-white"
            >
              {tag}
              <button
                onClick={() => toggleTag(tag)}
                className="ml-1 rounded-full hover:bg-selfprimary-700"
              >
                <svg
                  className="h-4 w-4"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            </span>
          ))}

          {selectedTags.length > 0 && (
            <button
              onClick={clearAllTags}
              className="text-sm text-danger-600 hover:text-danger-700"
            >
              {language === "hu" ? "Összes törlése" : "Clear all"}
            </button>
          )}
        </div>

        {isTagMenuOpen && (
          <div className="mt-2 rounded-lg border border-selfprimary-50 bg-selfprimary-bg p-4 shadow-lg">
            <input
              type="text"
              placeholder={
                language === "hu" ? "Címke keresése..." : "Search tags..."
              }
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="focus:outline-hidden mb-3 w-full rounded-lg border border-selfprimary-300 bg-transparent px-3 py-2 focus:border-selfprimary-500"
            />

            <div className="flex max-h-60 flex-wrap gap-2 overflow-y-auto">
              {filteredTags.length === 0 ? (
                <p className="text-sm text-foreground-500">
                  {language === "hu"
                    ? search
                      ? "Nincs találat"
                      : "Nincsenek elérhető címkék"
                    : search
                      ? "No results"
                      : "No available tags"}
                </p>
              ) : (
                filteredTags.map((tag) => (
                  <button
                    key={tag.id}
                    onClick={() => toggleTag(tag.tag_name)}
                    className={`rounded-full px-3 py-1 text-sm transition ${
                      selectedTags.includes(tag.tag_name)
                        ? "bg-selfprimary-600 text-white"
                        : "bg-selfprimary-100 text-selfprimary-700 hover:bg-selfprimary-200"
                    }`}
                  >
                    {tag.tag_name}
                  </button>
                ))
              )}
            </div>

            {isSubgallery && (
              <button
                onClick={() => setIsTagMenuOpen(false)}
                className="mt-3 text-sm text-foreground-500 hover:text-foreground-700"
              >
                {language === "hu" ? "Bezárás" : "Close"}
              </button>
            )}
          </div>
        )}
      </div>

      <PhotoGrid
        requiredTag={requiredTag}
        requiredTags={isSubgallery ? requiredTags : []}
        filterTags={selectedTags}
      />
    </div>
  );

  if (!authEndpoint) return gallery;

  return (
    <PasswordGate
      authEndpoint={authEndpoint}
      initialAuthenticated={initialAuthenticated}
      skipAuthCheck={skipAuth}
      title={title}
      description={description}
      language={language}
    >
      {gallery}
    </PasswordGate>
  );
};

export default GalleryWrapper;
