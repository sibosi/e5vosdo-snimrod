"use client";

import { MediaImageType } from "@/db/mediaPhotos";
import { MediaTagType } from "@/db/mediaTags";
import {
  faCompress,
  faDownload,
  faExpand,
  faStar,
  faSpinner,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

function getYouTubeIdFromUrl(url?: string): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtu.be") {
      const shortId = parsed.pathname.replace(/^\//, "").trim();
      return shortId.length === 11 ? shortId : null;
    }

    if (host === "youtube.com" || host === "m.youtube.com") {
      const fromQuery = parsed.searchParams.get("v");
      if (fromQuery?.length === 11) return fromQuery;

      const parts = parsed.pathname.split("/").filter(Boolean);
      const embedIndex = parts.indexOf("embed");
      if (embedIndex >= 0) {
        const embedded = parts[embedIndex + 1];
        return embedded?.length === 11 ? embedded : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

function getYouTubeEmbedUrl(url?: string): string | null {
  const id = getYouTubeIdFromUrl(url);
  return id ? `https://www.youtube.com/embed/${id}` : null;
}

function getYouTubeThumbnailUrl(url?: string): string | null {
  const id = getYouTubeIdFromUrl(url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

/**
 * Lazy loading kép komponens - csak akkor tölti be, ha látható.
 */
const LazyMedia = ({
  media,
  bgColor,
  width,
  height,
  size = "small",
  onClick,
}: {
  media: MediaImageType;
  bgColor?: string;
  width: number;
  height: number;
  size?: "small" | "large";
  onClick?: () => void;
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const containerRef = useRef<HTMLButtonElement>(null);

  // Intersection Observer - figyeli, hogy a kép látható-e
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            // Ha egyszer látható lett, többé nem kell figyelni
            observer.unobserve(element);
          }
        });
      },
      {
        rootMargin: "200px", // 200px-el a viewport előtt elkezdi betölteni
        threshold: 0,
      },
    );

    observer.observe(element);

    return () => {
      observer.unobserve(element);
    };
  }, []);

  const src =
    media.media_type === "video"
      ? getYouTubeThumbnailUrl(media.video_url)
      : `/api/media/${media.id}?size=${size}`;

  let content: React.ReactNode;
  if (!isVisible) {
    content = (
      <div
        style={{ width, height }}
        className="flex items-center justify-center"
      />
    );
  } else if (error) {
    content = (
      <div
        style={{ width, height }}
        className="flex items-center justify-center bg-red-100 text-sm text-red-500"
      >
        <p>Error</p>
      </div>
    );
  } else {
    content = (
      <>
        {!loaded && (
          <div
            style={{ width, height }}
            className="flex items-center justify-center text-sm text-gray-500"
          >
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-400 border-t-transparent" />
          </div>
        )}
        {src ? (
          <img
            src={src}
            alt={media.original_file_name ?? "image"}
            width={width}
            height={height}
            className={`object-cover ${loaded ? "" : "hidden"}`}
            onLoad={() => setLoaded(true)}
            onError={() => setError(true)}
          />
        ) : (
          <div
            style={{ width, height }}
            className="flex items-center justify-center bg-red-100 text-sm text-red-500"
          >
            <p>Invalid video URL</p>
          </div>
        )}
        {media.media_type === "video" && loaded && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="rounded-full bg-black/55 px-3 py-1 text-sm text-white">
              Play
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <button
      type="button"
      ref={containerRef}
      id={`media-thumbnail-${media.id}`}
      style={{ width, height, backgroundColor: bgColor ?? "gray" }}
      className="relative block cursor-pointer overflow-hidden border-0 p-0 text-left align-top"
      onClick={onClick}
      aria-label={media.original_file_name ?? "Open media"}
    >
      {content}
    </button>
  );
};

export interface PhotoGridProps {
  filterTags?: string[];
  starredImageIds?: number[];
  pendingStarIds?: Set<number>;
  showStarredOnly?: boolean;
  onToggleStar?: (imageId: number, starred: boolean) => Promise<void>;
  language?: "en" | "hu";
}

const PhotoGrid = ({
  filterTags = [],
  starredImageIds,
  pendingStarIds = new Set(),
  showStarredOnly = false,
  onToggleStar,
  language = "hu",
}: PhotoGridProps) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [imageFiles, setImageFiles] = useState<MediaImageType[]>();
  const [selected, setSelected] = useState<MediaImageType | null>(null);
  const [containerWidth, setContainerWidth] = useState(1200);
  const starredIds = useMemo(
    () => new Set(starredImageIds ?? []),
    [starredImageIds],
  );
  const visibleImages = useMemo(
    () =>
      (imageFiles ?? []).filter(
        (image) => !showStarredOnly || starredIds.has(image.id),
      ),
    [imageFiles, showStarredOnly, starredIds],
  );

  useEffect(() => {
    const updateWidth = () => {
      const min1 =
        window.innerWidth < 1024
          ? window.innerWidth - 32
          : window.innerWidth - 300;
      const width = Math.min(min1, 1200);
      setContainerWidth(width);
    };

    updateWidth();
    globalThis.addEventListener("resize", updateWidth);
    return () => globalThis.removeEventListener("resize", updateWidth);
  }, []);

  function loadImages() {
    setLoading(true);

    if (filterTags.length > 0) {
      // Készítsük el a kérést a szerver felé
      // A megadott tagek és a requiredTag is kötelező szűrők.
      // Az options objektum egyetlen paraméterként kerül átadásra
      fetch("/api/searchImagesByTags", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          module: "mediaTags",
        },
        body: JSON.stringify({
          filterTags: filterTags,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setImageFiles(data);
          } else {
            console.error("Invalid response:", data);
            setError("Failed to load images");
          }
        })
        .catch((err) => {
          console.error("Error fetching images:", err);
          setError("Error loading images");
        })
        .finally(() => setLoading(false));
    } else {
      // Ha nincs szűrő
      fetch("/api/getImages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          module: "mediaPhotos",
        },
        body: JSON.stringify({
          options: { byName: true, includeVideos: true },
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setImageFiles(data);
          } else {
            console.error("Invalid response:", data);
            setError("Failed to load images");
          }
        })
        .catch((err) => {
          console.error("Error fetching images:", err);
          setError("Error loading images");
        })
        .finally(() => setLoading(false));
    }
  }

  useEffect(() => {
    loadImages();
  }, [filterTags.join(",")]);

  const handleNextImage = useCallback(() => {
    if (!selected || visibleImages.length === 0) return;
    setSelected(null);
    const currentIndex = visibleImages.findIndex(
      (img) => img.id === selected.id,
    );
    if (currentIndex < 0) return;
    const nextIndex = (currentIndex + 1) % visibleImages.length;
    setSelected(visibleImages[nextIndex]);

    const prefetch1 = visibleImages[(nextIndex + 1) % visibleImages.length];
    const prefetch2 = visibleImages[(nextIndex + 2) % visibleImages.length];

    if (prefetch1 && (prefetch1.media_type ?? "image") === "image") {
      void fetch(`/api/media/${prefetch1.id}?size=large`);
    }
    if (prefetch2 && (prefetch2.media_type ?? "image") === "image") {
      void fetch(`/api/media/${prefetch2.id}?size=large`);
    }
  }, [selected, visibleImages]);

  const handlePreviousImage = useCallback(() => {
    if (!selected || visibleImages.length === 0) return;
    setSelected(null);
    const currentIndex = visibleImages.findIndex(
      (img) => img.id === selected.id,
    );
    if (currentIndex < 0) return;
    const previousIndex =
      (currentIndex - 1 + visibleImages.length) % visibleImages.length;
    setSelected(visibleImages[previousIndex]);

    const prefetch1 =
      visibleImages[
        (previousIndex - 1 + visibleImages.length) % visibleImages.length
      ];
    const prefetch2 =
      visibleImages[
        (previousIndex - 2 + visibleImages.length) % visibleImages.length
      ];

    if (prefetch1 && (prefetch1.media_type ?? "image") === "image") {
      void fetch(`/api/media/${prefetch1.id}?size=large`);
    }
    if (prefetch2 && (prefetch2.media_type ?? "image") === "image") {
      void fetch(`/api/media/${prefetch2.id}?size=large`);
    }
  }, [selected, visibleImages]);

  const closeModal = useCallback(() => setSelected(null), []);

  const organizeImagesIntoRows = useCallback(
    (images: MediaImageType[]) => {
      const rows: Array<
        Array<MediaImageType & { displayWidth: number; displayHeight: number }>
      > = [];
      const maxRowHeight = 150;
      const gap = 8;
      const minImagesPerRow = 3;

      let currentRow: Array<
        MediaImageType & { displayWidth: number; displayHeight: number }
      > = [];
      let currentRowWidth = 0;

      images.forEach((image, index) => {
        // Használjuk a small preview méreteit, vagy becsüljük 4:3 arányra
        const imgWidth = image.small_preview_width || 200;
        const imgHeight = image.small_preview_height || 150;
        const aspectRatio = imgWidth / imgHeight;
        const imageHeight = maxRowHeight;
        const imageWidth = imageHeight * aspectRatio;

        if (
          currentRowWidth + imageWidth + currentRow.length * gap >
            containerWidth &&
          currentRow.length >= minImagesPerRow
        ) {
          // Sor méretezése
          const totalGaps = (currentRow.length - 1) * gap;
          const availableWidth = containerWidth - totalGaps;
          const scaleFactor = availableWidth / currentRowWidth;

          currentRow.forEach((img) => {
            img.displayWidth *= scaleFactor;
            img.displayHeight *= scaleFactor;
          });

          rows.push(currentRow);
          currentRow = [];
          currentRowWidth = 0;
        }

        currentRow.push({
          ...image,
          displayWidth: imageWidth,
          displayHeight: imageHeight,
        });
        currentRowWidth += imageWidth;

        // Utolsó sor
        if (index === images.length - 1 && currentRow.length > 0) {
          const totalGaps = (currentRow.length - 1) * gap;
          const availableWidth = containerWidth - totalGaps;
          if (currentRowWidth > availableWidth) {
            const scaleFactor = availableWidth / currentRowWidth;
            currentRow.forEach((img) => {
              img.displayWidth *= scaleFactor;
              img.displayHeight *= scaleFactor;
            });
          }
          rows.push(currentRow);
        }
      });

      return rows;
    },
    [containerWidth],
  );

  const imageRows = useMemo(() => {
    if (!imageFiles) return [];
    return organizeImagesIntoRows(visibleImages);
  }, [imageFiles, organizeImagesIntoRows, visibleImages]);

  useEffect(() => {
    if (showStarredOnly && selected && !starredIds.has(selected.id)) {
      setSelected(null);
    }
  }, [selected, showStarredOnly, starredIds]);

  useEffect(() => {
    if (!selected) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
      if (e.key === "ArrowRight") handleNextImage();
      if (e.key === "ArrowLeft") handlePreviousImage();
    };
    // scroll to / focus on the right image in the background when modal is open and user presses arrow keys

    const thumbnailElement = document.getElementById(
      `media-thumbnail-${selected.id}`,
    );
    if (thumbnailElement) {
      thumbnailElement.scrollIntoView({ behavior: "smooth", block: "center" });
      thumbnailElement.focus();
    }

    globalThis.addEventListener("keydown", onKey);
    return () => globalThis.removeEventListener("keydown", onKey);
  }, [selected, closeModal, handleNextImage, handlePreviousImage]);

  const downloadOriginal = useCallback(
    async (imageId: number, suggestedName?: string | null) => {
      try {
        const res = await fetch(`/api/media/${imageId}?size=full`);
        if (!res.ok) {
          throw new Error(`Download failed: ${res.status}`);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = suggestedName || "image.webp";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch (e) {
        console.error(e);
        alert("Download failed.");
      }
    },
    [],
  );

  if (loading) {
    return <div className="p-8">Loading...</div>;
  }

  if (error) {
    return (
      <div className="mb-4 rounded-3xl border-2 border-danger-400 bg-danger-100 p-4">
        <p className="text-danger-700">{error}</p>
        <button
          onClick={() => globalThis.location.reload()}
          className="mt-2 rounded-sm bg-danger-500 px-4 py-2 text-foreground"
        >
          Reload
        </button>
      </div>
    );
  }

  return (
    <div>
      {imageFiles === undefined && (
        <div className="p-8 text-center">
          <p>Loading images...</p>
        </div>
      )}

      {visibleImages.length === 0 ? (
        <div className="p-8 text-center">
          <p>
            {showStarredOnly
              ? language === "hu"
                ? "Nincsenek csillagozott képek."
                : "No starred images."
              : "No images in the gallery."}
          </p>
          <button
            onClick={() => loadImages()}
            className="mt-4 rounded-sm bg-selfprimary-500 px-4 py-2 text-selfprimary-50"
          >
            Reload
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {imageRows.map((row, rowIndex) => (
            <div key={rowIndex} className="flex justify-center gap-2">
              {row.map((image) => (
                <div
                  key={image.id}
                  className="relative"
                  style={{
                    width: Math.round(image.displayWidth),
                    height: Math.round(image.displayHeight),
                  }}
                >
                  <LazyMedia
                    media={image}
                    bgColor={image.color}
                    width={Math.round(image.displayWidth)}
                    height={Math.round(image.displayHeight)}
                    size="small"
                    onClick={() => setSelected(image)}
                  />
                  {starredImageIds !== undefined && starredIds.has(image.id) && onToggleStar && (
                    <div className="absolute right-2 top-2 z-10">
                      <MediaStarButton
                        starred={starredIds.has(image.id)}
                        pending={pendingStarIds.has(image.id)}
                        language={language}
                        onClick={() =>
                          void onToggleStar(image.id, !starredIds.has(image.id))
                        }
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {selected && (
        <MediaModal
          media={selected}
          onClose={closeModal}
          onDownload={() =>
            downloadOriginal(selected.id, selected.original_file_name)
          }
          handleNextImage={handleNextImage}
          handlePreviousImage={handlePreviousImage}
          isStarred={starredIds.has(selected.id)}
          starPending={pendingStarIds.has(selected.id)}
          onToggleStar={onToggleStar}
          language={language}
        />
      )}
    </div>
  );
};

function MediaStarButton({
  starred,
  pending,
  language,
  onClick,
}: Readonly<{
  starred: boolean;
  pending: boolean;
  language: "en" | "hu";
  onClick: () => void;
}>) {
  const label =
    language === "hu"
      ? starred
        ? "Eltávolítás a csillagozottak közül"
        : "Kép csillagozása"
      : starred
        ? "Remove star"
        : "Star image";

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={starred}
      disabled={pending}
      onClick={onClick}
      className={`flex h-9 w-9 items-center justify-center rounded-full bg-black/65 hover:bg-black/80 disabled:cursor-wait disabled:opacity-60 ${
        starred ? "text-yellow-400" : "text-white"
      }`}
    >
      <FontAwesomeIcon icon={faStar} aria-hidden="true" />
    </button>
  );
}

async function getMadeByTagsForImage(imageId: number): Promise<string[]> {
  try {
    const res = await fetch(`/api/media/tags?imageId=${imageId}`);
    if (!res.ok) return [];

    const data = await res.json();
    if (!Array.isArray(data?.tags)) return [];

    return data.tags
      .filter(
        (t: MediaTagType) =>
          t.tag_type === "madeBy" || t.tag_name.startsWith("Made by:"),
      )
      .map((t: { tag_name: string }) =>
        t.tag_name.replaceAll("Made by:", "").trim(),
      );
  } catch (err) {
    console.error("Error fetching tags:", err);
    return [];
  }
}

function MediaLoadState({
  loaded,
  error,
  fullscreen,
}: Readonly<{
  loaded: boolean;
  error: boolean;
  fullscreen: boolean;
}>) {
  if (loaded || error) {
    return error ? (
      <div
        className={
          fullscreen
            ? "z-10 p-8 text-sm text-danger-600"
            : "p-8 text-sm text-danger-600"
        }
      >
        Error loading media
      </div>
    ) : null;
  }

  return (
    <div
      className={
        fullscreen
          ? "z-10 p-8 text-sm text-foreground-600"
          : "p-8 text-sm text-foreground-600"
      }
    >
      Loading...
    </div>
  );
}

function MediaViewer({
  isVideo,
  videoEmbedSrc,
  imageSrc,
  title,
  loaded,
  fullscreen,
  onLoaded,
  onError,
}: Readonly<{
  isVideo: boolean;
  videoEmbedSrc: string | null;
  imageSrc: string;
  title: string;
  loaded: boolean;
  fullscreen: boolean;
  onLoaded: () => void;
  onError: () => void;
}>) {
  const hiddenClass = loaded ? "" : "hidden";
  const videoClass = fullscreen
    ? `z-10 aspect-video w-full max-w-[96vw] ${hiddenClass}`
    : `aspect-video w-full ${hiddenClass}`;
  const imageClass = fullscreen
    ? `z-10 max-h-[92vh] w-auto max-w-[96vw] object-contain ${hiddenClass}`
    : `max-h-[80vh] w-auto max-w-full object-contain ${hiddenClass}`;

  if (isVideo && videoEmbedSrc) {
    return (
      <iframe
        src={videoEmbedSrc}
        className={videoClass}
        onLoad={onLoaded}
        onError={onError}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        title={title}
      ></iframe>
    );
  }

  return (
    <img
      src={imageSrc}
      alt={title}
      className={imageClass}
      onLoad={onLoaded}
      onError={onError}
    />
  );
}

function MadeByBadge({
  isImage,
  madeByTags,
  fullscreen,
}: Readonly<{
  isImage: boolean;
  madeByTags: string[];
  fullscreen: boolean;
}>) {
  if (!isImage || madeByTags.length === 0) return null;

  return (
    <div
      className={
        fullscreen
          ? "absolute bottom-4 right-4 rounded-lg bg-black/70 px-3 py-2"
          : "absolute bottom-2 right-2 rounded-lg bg-black/70 px-2 py-1"
      }
    >
      <div
        className={
          fullscreen
            ? "flex items-center gap-2 text-sm text-white"
            : "flex items-center gap-2 text-xs text-white"
        }
      >
        <p>Keszitette:</p>
        <p className="font-semibold">{madeByTags.join(", ")}</p>
      </div>
    </div>
  );
}

const MediaModal = ({
  media,
  onClose,
  onDownload,
  handleNextImage,
  handlePreviousImage,
  isStarred,
  starPending,
  onToggleStar,
  language,
}: {
  media: MediaImageType;
  onClose: () => void;
  onDownload: () => Promise<void> | void;
  handleNextImage: () => void;
  handlePreviousImage: () => void;
  isStarred: boolean;
  starPending: boolean;
  onToggleStar?: (imageId: number, starred: boolean) => Promise<void>;
  language: "en" | "hu";
}) => {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [madeByTags, setMadeByTags] = useState<string[]>([]);
  const isImage = (media.media_type ?? "image") === "image";
  const isVideo = !isImage;

  // Fetch madeBy tags for the image
  useEffect(() => {
    if (media.media_type === "video") {
      setMadeByTags([]);
      return;
    }

    void getMadeByTagsForImage(media.id).then((tags) => setMadeByTags(tags));
  }, [media.id, media.media_type]);

  const title = media.original_file_name || "Image";
  const videoEmbedSrc = getYouTubeEmbedUrl(media.video_url);
  const imageSrc = `/api/media/${media.id}?size=large`;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await onDownload();
    } finally {
      setDownloading(false);
    }
  };

  // Reseteljük a loaded state-et, amikor új képre vált
  useEffect(() => {
    setLoaded(false);
    setError(false);
    setMadeByTags([]);
  }, [media.id]);

  // Fullscreen overlay mode
  if (isFullscreen) {
    return (
      <div className="z-60 fixed inset-0 flex items-center justify-center bg-black p-4">
        <button
          type="button"
          aria-label="Exit"
          className="absolute inset-0"
          onClick={() => setIsFullscreen(false)}
        />
        <MediaLoadState loaded={loaded} error={error} fullscreen={true} />
        <MediaViewer
          isVideo={isVideo}
          videoEmbedSrc={videoEmbedSrc}
          imageSrc={imageSrc}
          title={title}
          loaded={loaded}
          fullscreen={true}
          onLoaded={() => setLoaded(true)}
          onError={() => setError(true)}
        />
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleNextImage();
          }}
          className="absolute right-4 z-10 h-12 w-12 self-center rounded-full bg-foreground-300 text-center text-2xl opacity-70 hover:opacity-100"
        >
          ➜
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            handlePreviousImage();
          }}
          className="absolute left-4 z-10 h-12 w-12 rotate-180 self-center rounded-full bg-foreground-300 text-center text-2xl opacity-70 hover:opacity-100"
        >
          ➜
        </button>

        <div className="absolute right-4 top-4 z-20 flex gap-2">
          {onToggleStar && (
            <MediaStarButton
              starred={isStarred}
              pending={starPending}
              language={language}
              onClick={() => void onToggleStar(media.id, !isStarred)}
            />
          )}
          {isImage && (
            <button
              type="button"
              aria-label={downloading ? "Downloading" : "Download"}
              title={downloading ? "Downloading" : "Download"}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-selfprimary-600 text-foreground-50 hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={(e) => {
                e.stopPropagation();
                void handleDownload();
              }}
              disabled={downloading}
            >
              <FontAwesomeIcon
                icon={downloading ? faSpinner : faDownload}
                spin={downloading}
                aria-hidden="true"
              />
            </button>
          )}
          <button
            type="button"
            aria-label="Exit fullscreen"
            title="Exit fullscreen"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-selfprimary-600 text-foreground-50 hover:opacity-80"
            onClick={() => setIsFullscreen(false)}
          >
            <FontAwesomeIcon icon={faCompress} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Exit"
            title="Exit"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-selfsecondary-600 text-foreground-50 hover:opacity-80"
            onClick={onClose}
          >
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </div>

        {/* Made By Tags - Fullscreen */}
        <MadeByBadge
          isImage={isImage}
          madeByTags={madeByTags}
          fullscreen={true}
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-black/60"
        onClick={onClose}
      />

      <div className="relative z-10 max-h-[90vh] w-full max-w-5xl rounded-xl bg-selfprimary-bg p-3 shadow-2xl">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2
            className="truncate text-lg font-semibold text-selfprimary-800"
            title={title}
          >
            {title}
          </h2>
          <div className="flex gap-2">
            {onToggleStar && (
              <MediaStarButton
                starred={isStarred}
                pending={starPending}
                language={language}
                onClick={() => void onToggleStar(media.id, !isStarred)}
              />
            )}
            {isImage && (
              <button
                type="button"
                aria-label={downloading ? "Downloading" : "Download"}
                title={downloading ? "Downloading" : "Download"}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-selfprimary-500 text-foreground-50 hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={handleDownload}
                disabled={downloading}
              >
                <FontAwesomeIcon
                  icon={downloading ? faSpinner : faDownload}
                  spin={downloading}
                  aria-hidden="true"
                />
              </button>
            )}
            <button
              type="button"
              aria-label="Fullscreen"
              title="Fullscreen"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-selfprimary-500 text-foreground-50 hover:opacity-80"
              onClick={() => setIsFullscreen(true)}
            >
              <FontAwesomeIcon icon={faExpand} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Close"
              title="Close"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-selfsecondary-600 text-foreground-50 hover:opacity-80"
              onClick={onClose}
            >
              <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className="relative flex max-h-[80vh] items-center justify-center overflow-auto rounded-lg border"
          style={{ backgroundColor: media.color ?? "#f3f4f6" }}
        >
          <MediaLoadState loaded={loaded} error={error} fullscreen={false} />
          <MediaViewer
            isVideo={isVideo}
            videoEmbedSrc={videoEmbedSrc}
            imageSrc={imageSrc}
            title={title}
            loaded={loaded}
            fullscreen={false}
            onLoaded={() => setLoaded(true)}
            onError={() => setError(true)}
          />
          <button
            onClick={handleNextImage}
            className="absolute right-0 h-10 w-10 items-center rounded-full bg-foreground-300 text-center text-lg opacity-70 hover:opacity-100"
          >
            ➜
          </button>
          <button
            onClick={handlePreviousImage}
            className="absolute left-0 h-10 w-10 rotate-180 items-center rounded-full bg-foreground-300 text-center text-lg opacity-70 hover:opacity-100"
          >
            ➜
          </button>

          {/* Made By Tags */}
          <MadeByBadge
            isImage={isImage}
            madeByTags={madeByTags}
            fullscreen={false}
          />
        </div>
      </div>
    </div>
  );
};

export default PhotoGrid;
