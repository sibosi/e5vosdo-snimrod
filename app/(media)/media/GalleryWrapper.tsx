"use client";

import { MediaTagType } from "@/db/mediaTags";
import PasswordGate from "@/components/PasswordGate";
import { faStar } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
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
  initialTags?: string[];
  requiredTags?: string[];
  initialAuthenticated?: boolean;
  skipAuth?: boolean;
  authEndpoint?: string;
  title?: string;
  description?: string;
  language?: "en" | "hu";
  testing?: boolean;
}

const GalleryWrapper = ({
  initialTags = [],
  requiredTags = [],
  initialAuthenticated = false,
  skipAuth = false,
  authEndpoint,
  title = "Eötvös Média - Gallery",
  description = "",
  language = "hu",
  testing = false,
}: GalleryWrapperProps) => {
  const isSubgallery = Boolean(authEndpoint);
  const [selectedTags, setSelectedTags] = useState<string[]>(initialTags);
  const filterTags = [...new Set([...requiredTags, ...selectedTags])];
  const filterTagsKey = JSON.stringify(filterTags);

  const [recommendedSearchTags, setRecommendedSearchTags] = useState<
    MediaTagType[]
  >([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [allAvailableTags, setAllAvailableTags] = useState<MediaTagType[]>([]);
  const [isTagMenuOpen, setIsTagMenuOpen] = useState(false);
  const [starredImageIds, setStarredImageIds] = useState<number[]>();
  const [pendingStarIds, setPendingStarIds] = useState<Set<number>>(new Set());
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const [starError, setStarError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchStarredImages() {
      try {
        const response = await fetch("/api/media/stars");
        if (response.status === 401 || response.status === 403) return;
        if (!response.ok) {
          throw new Error(`Star lookup failed with status ${response.status}`);
        }

        const data: unknown = await response.json();
        if (
          typeof data !== "object" ||
          data === null ||
          !("imageIds" in data) ||
          !Array.isArray(data.imageIds) ||
          !data.imageIds.every(
            (imageId: unknown) =>
              typeof imageId === "number" && Number.isSafeInteger(imageId),
          )
        ) {
          throw new Error("Invalid response from starred images");
        }

        if (!cancelled) setStarredImageIds(data.imageIds);
      } catch (error) {
        if (cancelled) return;
        console.error("Error fetching starred images:", error);
        setStarError(
          language === "hu"
            ? "A csillagozott képek betöltése nem sikerült."
            : "Failed to load starred images.",
        );
      }
    }

    void fetchStarredImages();
    return () => {
      cancelled = true;
    };
  }, [language]);

  const toggleStar = async (imageId: number, starred: boolean) => {
    setPendingStarIds((previous) => new Set(previous).add(imageId));
    setStarError("");
    try {
      const response = await fetch("/api/media/stars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageId, starred }),
      });
      if (!response.ok) {
        throw new Error(`Star update failed with status ${response.status}`);
      }

      const data: unknown = await response.json();
      if (
        typeof data !== "object" ||
        data === null ||
        !("starred" in data) ||
        data.starred !== starred
      ) {
        throw new Error("Invalid response from star update");
      }

      setStarredImageIds((previous) => {
        const ids = previous ?? [];
        return starred
          ? [...new Set([...ids, imageId])]
          : ids.filter((id) => id !== imageId);
      });
    } catch (error) {
      console.error("Error updating image star:", error);
      setStarError(
        language === "hu"
          ? "A csillagozás sikertelen."
          : "Failed to star image.",
      );
    } finally {
      setPendingStarIds((previous) => {
        const next = new Set(previous);
        next.delete(imageId);
        return next;
      });
    }
  };

  // fetch navigation-tags
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    const requestedFilterTags: string[] = JSON.parse(filterTagsKey);
    requestedFilterTags.forEach((tag) => params.append("filterTags", tag));
    async function fetchNavigationTags() {
      try {
        const response = await fetch(
          `/api/media/navigation-tags?${params.toString()}`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(`Tag lookup failed with status ${response.status}`);
        }

        const tagsWithTypes: unknown = await response.json();
        if (!isMediaTagArray(tagsWithTypes)) {
          throw new Error("Invalid response from navigation tags");
        }

        const selectedTagNames = new Set(requestedFilterTags);
        const availableTags = tagsWithTypes.filter(
          (tag) => !selectedTagNames.has(tag.tag_name),
        );
        setAllAvailableTags(availableTags);

        const calculateRecommendedSearchTags = [];
        const hasSelectedYear = tagsWithTypes.some(
          (tag) =>
            selectedTagNames.has(tag.tag_name) && tag.tag_type === "year",
        );
        const hasSelectedEventMain = tagsWithTypes.some(
          (tag) =>
            selectedTagNames.has(tag.tag_name) && tag.tag_type === "event_main",
        );

        if (!hasSelectedYear) {
          calculateRecommendedSearchTags.push(
            ...availableTags.filter((tag) => tag.tag_type === "year"),
          );
        } else {
          calculateRecommendedSearchTags.push(
            ...availableTags.filter((tag) => tag.tag_type === "event_main"),
          );
        }

        if (hasSelectedEventMain) {
          calculateRecommendedSearchTags.push(
            ...availableTags.filter((tag) => tag.tag_type === "event_part"),
          );
        }

        setRecommendedSearchTags(calculateRecommendedSearchTags);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("Error fetching navigation tags:", error);
      }
    }

    void fetchNavigationTags();
    globalThis.addEventListener(
      "password-gate-authenticated",
      fetchNavigationTags,
    );

    return () => {
      controller.abort();
      globalThis.removeEventListener(
        "password-gate-authenticated",
        fetchNavigationTags,
      );
    };
  }, [filterTagsKey]);

  useEffect(() => {
    if (isSubgallery) return;

    const path = selectedTags.length
      ? `/media/${selectedTags.map((tag) => encodeURIComponent(tag)).join(",")}`
      : "/media";
    window.history.replaceState(null, "", path);
  }, [isSubgallery, selectedTags]);

  const toggleTag = (tagName: string) => {
    setSelectedTags((previousTags) => {
      if (previousTags.includes(tagName)) {
        return previousTags.filter((tag) => tag !== tagName);
      }

      return [...previousTags, tagName];
    });
    setSearchQuery("");
  };

  const clearAllTags = () => {
    setSelectedTags([]);
    setSearchQuery("");
  };

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const searchResults = normalizedSearchQuery
    ? allAvailableTags.filter((tag) =>
        tag.tag_name.toLowerCase().includes(normalizedSearchQuery),
      )
    : recommendedSearchTags;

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

          {starredImageIds !== undefined && (
            <button
              type="button"
              aria-pressed={showStarredOnly}
              onClick={() => setShowStarredOnly((previous) => !previous)}
              className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm transition ${
                showStarredOnly
                  ? "bg-yellow-400 text-yellow-950"
                  : "bg-yellow-100 text-yellow-800 hover:bg-yellow-200"
              }`}
            >
              <FontAwesomeIcon icon={faStar} aria-hidden="true" />
              {language === "hu" ? "Csillagozott" : "Starred"}
            </button>
          )}

          {selectedTags.length > 0 && (
            <button
              onClick={clearAllTags}
              className="text-sm text-danger-600 hover:text-danger-700"
            >
              {language === "hu" ? "Összes törlése" : "Clear all"}
            </button>
          )}
        </div>

        {starError && (
          <p className="mt-2 text-sm text-danger-600">{starError}</p>
        )}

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
              {searchResults.length === 0 ? (
                <p className="text-sm text-foreground-500">
                  {language === "hu"
                    ? searchQuery
                      ? "Nincs találat"
                      : "Nincsenek elérhető címkék"
                    : searchQuery
                      ? "No results"
                      : "No available tags"}
                </p>
              ) : (
                searchResults.map((tag) => (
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

      {!testing ? (
        <PhotoGrid
          filterTags={filterTags}
          starredImageIds={starredImageIds}
          pendingStarIds={pendingStarIds}
          showStarredOnly={showStarredOnly}
          onToggleStar={toggleStar}
          language={language}
        />
      ) : (
        <div className="p-4">Testing mode</div>
      )}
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
