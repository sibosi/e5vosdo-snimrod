"use client";
import { MediaTagType } from "@/db/mediaTags";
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

const PhotoGridWrapper = ({
  requiredTag,
  initialTags = [],
}: {
  requiredTag?: string;
  initialTags?: string[];
}) => {
  const [availableTags, setAvailableTags] = useState<MediaTagType[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>(initialTags);
  const [searchQuery, setSearchQuery] = useState("");
  const [isTagMenuOpen, setIsTagMenuOpen] = useState(false);

  const [
    requiredAndSelectedTagsWithTypes,
    setRequiredAndSelectedTagsWithTypes,
  ] = useState<MediaTagType[]>([]);

  useEffect(() => {
    const path = selectedTags.length
      ? `/media/${selectedTags.map((tag) => encodeURIComponent(tag)).join(",")}`
      : "/media";

    window.history.replaceState(null, "", path);
  }, [selectedTags]);

  async function fetchNavigationTags() {
    const params = new URLSearchParams();
    params.append("requiredTags", requiredTag || "");
    selectedTags.forEach((tag) => params.append("requiredTags", tag));

    try {
      const navigationTags = await (
        await fetch(`/api/media/navigation-tags?${params.toString()}`)
      ).json();

      if (Array.isArray(navigationTags)) {
        setRequiredAndSelectedTagsWithTypes(
          navigationTags.filter((tag: MediaTagType) =>
            [...selectedTags, requiredTag || ""].includes(tag.tag_name),
          ),
        );
        setAvailableTags(
          navigationTags.filter(
            (tag: MediaTagType) =>
              ![...selectedTags, requiredTag || ""].includes(tag.tag_name),
          ),
        );
      } else {
        console.error(
          "Invalid response format for navigation tags:",
          navigationTags,
        );
      }
    } catch (err) {
      console.error("Error fetching tags:", err);
    }
  }

  useEffect(() => {
    void fetchNavigationTags();
  }, [requiredTag, selectedTags]);

  const filteredTags = [];

  // If there aren't any tags of type "year", add years to the filteredTags array
  if (
    !requiredAndSelectedTagsWithTypes.some((tag) => tag.tag_type === "year")
  ) {
    filteredTags.push(
      ...availableTags.filter((tag) => tag.tag_type === "year"),
    );
  }

  // If there aren't any tags of type "event_main", add event mains to the filteredTags array
  if (
    !requiredAndSelectedTagsWithTypes.some(
      (tag) => tag.tag_type === "event_main",
    )
  ) {
    filteredTags.push(
      ...availableTags.filter((tag) => tag.tag_type === "event_main"),
    );
  }

  // If there is a event_main tag, add all relevant tags of type "event_part" to the filteredTags array
  if (
    requiredAndSelectedTagsWithTypes.some(
      (tag) => tag.tag_type === "event_main",
    )
  ) {
    filteredTags.push(
      ...availableTags.filter((tag) => tag.tag_type === "event_part"),
    );
  }

  const toggleTag = (tagName: string) => {
    setSelectedTags((prev) => {
      const selectedIndex = prev.indexOf(tagName);
      if (selectedIndex >= 0) {
        return prev.filter((tag) => tag !== tagName);
      }
      if (prev.length >= 3) return prev;
      return [...prev, tagName];
    });
  };

  const clearAllTags = () => {
    setSelectedTags([]);
    setSearchQuery("");
  };

  return (
    <div className="pb-8">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="pt-2 text-2xl font-bold">Eötvös Média - Gallery</h1>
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
            Szűrés címke alapján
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
              Összes törlése
            </button>
          )}
        </div>

        {isTagMenuOpen && (
          <div className="mt-2 rounded-lg border border-selfprimary-50 bg-selfprimary-bg p-4 shadow-lg">
            <input
              type="text"
              placeholder="Címke keresése..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="focus:outline-hidden mb-3 w-full rounded-lg border border-selfprimary-300 bg-transparent px-3 py-2 focus:border-selfprimary-500"
            />

            <div className="flex max-h-60 flex-wrap gap-2 overflow-y-auto">
              {filteredTags.length === 0 ? (
                <p className="text-sm text-foreground-500">
                  {searchQuery ? "Nincs találat" : "Nincsenek elérhető címkék"}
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
          </div>
        )}
      </div>

      <PhotoGrid requiredTag={requiredTag} filterTags={selectedTags} />
    </div>
  );
};

export default PhotoGridWrapper;
