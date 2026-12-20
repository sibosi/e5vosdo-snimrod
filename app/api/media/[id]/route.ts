import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAuth } from "@/db/dbreq";
import {
  getImageById,
  updateImagePreview,
  MediaImageType,
} from "@/db/mediaPhotos";
import { imageHasTag } from "@/db/mediaTags";
import { getDriveClient } from "@/db/autobackup";
import {
  isCached,
  readCachedFile,
  writeCacheFile,
  type PreviewSize,
} from "@/lib/mediaCache";
import {
  PREVIEW_CONFIG,
  PREVIEW_FOLDER_ID,
  MIN_QUALITY_THRESHOLD,
  MAX_COMPRESSION_ATTEMPTS,
} from "@/config/mediaPreview";
import {
  SZALAGAVATO_COOKIE_NAME,
  verifySzalagavatoToken,
} from "@/lib/szalagavatoAuth";
import { BIMUN_COOKIE_NAME, verifyBimunToken } from "@/lib/bimunAuth";
import { ENMUN_COOKIE_NAME, verifyEnmunToken } from "@/lib/enmunAuth";
import sharp from "sharp";
import { Readable } from "stream";

const BIMUN_SKIP_AUTH = process.env.BIMUN_SKIP_AUTH === "true";
const DONT_CACHE_TAG = "dont-cache";

/** Segéd: stream -> Buffer */
async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (c) => chunks.push(Buffer.from(c)));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", (err) =>
      reject(err instanceof Error ? err : new Error(String(err))),
    );
  });
}

/**
 * Letölti a már meglévő preview-t a Drive-ról (ha van).
 */
async function fetchPreviewFromDrive(
  previewDriveId: string,
): Promise<Buffer | null> {
  try {
    const drive = getDriveClient();
    const res: any = await drive.files.get(
      { fileId: previewDriveId, alt: "media", supportsAllDrives: true } as any,
      { responseType: "stream" } as any,
    );
    return await streamToBuffer(res.data);
  } catch (error) {
    console.error("[media-proxy] Error fetching preview from Drive:", error);
    return null;
  }
}

/**
 * Feltölti a preview-t a Drive-ra és visszaadja az új file ID-t.
 */
async function uploadPreviewToDrive(
  buffer: Buffer,
  originalFileName: string,
  size: PreviewSize,
): Promise<string | null> {
  if (!PREVIEW_FOLDER_ID) {
    console.error("[media-proxy] PREVIEW_FOLDER_ID not set");
    return null;
  }

  try {
    const drive = getDriveClient();
    const previewName = `${originalFileName.replace(/\.[^/.]+$/, "")}_${size}.webp`;

    const mediaStream = Readable.from(buffer);
    const uploadRes: any = await drive.files.create(
      {
        requestBody: {
          name: previewName,
          parents: [PREVIEW_FOLDER_ID],
          mimeType: "image/webp",
        },
        media: {
          mimeType: "image/webp",
          body: mediaStream,
        },
        supportsAllDrives: true,
      } as any,
      { fields: "id" } as any,
    );

    const driveId = uploadRes.data?.id as string | undefined;
    console.log(
      `[media-proxy] Uploaded preview to Drive: ${previewName} -> ${driveId}`,
    );
    return driveId ?? null;
  } catch (error) {
    console.error("[media-proxy] Error uploading preview to Drive:", error);
    return null;
  }
}

/**
 * Letölti az eredeti képet és tömöríti preview-vá.
 */
async function compressOriginalToPreview(
  originalDriveId: string,
  size: PreviewSize,
): Promise<{ buffer: Buffer; width: number; height: number } | null> {
  try {
    const drive = getDriveClient();

    // Eredeti kép letöltése
    const res: any = await drive.files.get(
      { fileId: originalDriveId, alt: "media", supportsAllDrives: true } as any,
      { responseType: "stream" } as any,
    );

    const fileBuffer = await streamToBuffer(res.data);
    const config = PREVIEW_CONFIG[size];

    // Resize és tömörítés
    let sharpInstance = sharp(fileBuffer).rotate(); // EXIF orientáció

    if (size === "small") {
      sharpInstance = sharpInstance.resize({
        height: config.height,
        withoutEnlargement: true,
      });
    } else {
      sharpInstance = sharpInstance.resize({
        width: config.width,
        withoutEnlargement: true,
      });
    }

    // WebP tömörítés célméretre
    let quality = config.quality;
    let buffer: Buffer;
    let attempts = 0;

    do {
      buffer = await sharpInstance.clone().webp({ quality }).toBuffer();
      if (
        buffer.length <= config.targetBytes ||
        quality <= MIN_QUALITY_THRESHOLD
      )
        break;
      quality -= 10;
      attempts++;
    } while (attempts < MAX_COMPRESSION_ATTEMPTS);

    // Méretek lekérése
    const metadata = await sharp(buffer).metadata();

    return {
      buffer,
      width: metadata.width ?? 0,
      height: metadata.height ?? 0,
    };
  } catch (error) {
    console.error("[media-proxy] Error compressing original:", error);
    return null;
  }
}

/**
 * Visszaadja a megfelelő preview Drive ID-t a képből.
 */
function getPreviewDriveId(
  image: MediaImageType,
  size: PreviewSize,
): string | undefined {
  return size === "small"
    ? image.small_preview_drive_id
    : image.large_preview_drive_id;
}

/**
 * GET /api/media/[id]?size=small|large|full
 *
 * Prioritás:
 * 1. Helyi cache (leggyorsabb)
 * 2. Drive-on tárolt preview (szerver újraindítás után)
 * 3. Eredeti képből generálás + feltöltés Drive-ra + helyi cache
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (BIMUN_SKIP_AUTH) {
    return await serveMedia(request, params);
  }

  // Auth ellenőrzés - bejelentkezett user VAGY szalagavatós cookie
  let isAuthenticated = false;
  const selfUser = await getAuth();

  if (selfUser) {
    isAuthenticated = true;
  } else {
    // Check szalagavato / bimun cookie
    const cookieStore = await cookies();
    const szalagavatoCookie = cookieStore.get(SZALAGAVATO_COOKIE_NAME);
    const bimunCookie = cookieStore.get(BIMUN_COOKIE_NAME);
    const enmunCookie = cookieStore.get(ENMUN_COOKIE_NAME);
    if (verifySzalagavatoToken(szalagavatoCookie?.value || "")) {
      isAuthenticated = true;
    }
    if (verifyBimunToken(bimunCookie?.value || "")) {
      isAuthenticated = true;
    }
    if (verifyEnmunToken(enmunCookie?.value || "")) {
      isAuthenticated = true;
    }
  }

  if (!isAuthenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return await serveMedia(request, params);
}

async function serveMedia(request: Request, params: Promise<{ id: string }>) {
  const { id } = await params;
  const imageId = Number.parseInt(id, 10);

  if (Number.isNaN(imageId)) {
    return NextResponse.json({ error: "Invalid image ID" }, { status: 400 });
  }

  const url = new URL(request.url);
  const size: PreviewSize | "full" =
    (url.searchParams.get("size") as any) || "small";

  if (size === "full") {
    const originalImage = await getImageById(imageId);
    if (!originalImage) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    try {
      const drive = getDriveClient();

      const fileMeta: any = await drive.files.get({
        fileId: originalImage.original_drive_id,
        fields: "size,mimeType",
        supportsAllDrives: true,
      });

      const fileSize = fileMeta.data?.size;
      const mimeType = fileMeta.data?.mimeType || "image/jpeg";

      const res: any = await drive.files.get(
        {
          fileId: originalImage.original_drive_id,
          alt: "media",
          supportsAllDrives: true,
        } as any,
        { responseType: "stream" } as any,
      );

      const webStream = Readable.toWeb(res.data) as ReadableStream<Uint8Array>;

      const headers: Record<string, string> = {
        "Content-Type": mimeType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Disposition": `attachment; filename="${originalImage.original_file_name || "image.jpg"}"`,
        "X-Cache": "FULL-DRIVE-STREAM",
      };

      if (fileSize) {
        headers["Content-Length"] = fileSize;
      }

      return new NextResponse(webStream, { headers });
    } catch (error) {
      console.error("[media-proxy] Error streaming full image:", error);
      return NextResponse.json(
        { error: "Failed to fetch original image from Drive" },
        { status: 500 },
      );
    }
  }

  if (size !== "small" && size !== "large") {
    return NextResponse.json(
      { error: "Invalid size, use 'small' or 'large'" },
      { status: 400 },
    );
  }

  // Kép adatok lekérése DB-ből
  const image = await getImageById(imageId);
  if (!image) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  if ((image.media_type ?? "image") === "video") {
    return NextResponse.json(
      { error: "This endpoint serves image files only" },
      { status: 400 },
    );
  }

  const bypassServerCache = await imageHasTag(imageId, DONT_CACHE_TAG);

  // === 1. HELYI CACHE ELLENŐRZÉS ===
  if (isCached(imageId, size)) {
    const cachedBuffer = readCachedFile(imageId, size);
    if (cachedBuffer) {
      return new NextResponse(new Uint8Array(cachedBuffer), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Cache": "HIT-LOCAL",
        },
      });
    }
  }

  // === 2. DRIVE-ON TÁROLT PREVIEW ELLENŐRZÉS ===
  const previewDriveId = bypassServerCache
    ? undefined
    : getPreviewDriveId(image, size);
  if (previewDriveId) {
    console.log(
      `[media-proxy] Local cache MISS, fetching preview from Drive: ${previewDriveId}`,
    );

    const driveBuffer = await fetchPreviewFromDrive(previewDriveId);
    if (driveBuffer) {
      // Helyi cache-be mentés a következő kéréshez
      writeCacheFile(imageId, size, driveBuffer);

      return new NextResponse(new Uint8Array(driveBuffer), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Cache": "HIT-DRIVE",
        },
      });
    }
    // Ha a Drive-ról nem sikerült letölteni, folytatjuk az eredeti generálással
    console.warn(`[media-proxy] Failed to fetch from Drive, regenerating...`);
  }

  // === 3. EREDETI KÉPBŐL GENERÁLÁS ===
  console.log(
    `[media-proxy] No preview exists for image ${imageId} (${size}), generating from original...`,
  );

  const result = await compressOriginalToPreview(image.original_drive_id, size);
  if (!result) {
    return NextResponse.json(
      { error: "Failed to generate preview from original" },
      { status: 500 },
    );
  }

  // Helyi cache-be mentés
  if (!bypassServerCache) {
    writeCacheFile(imageId, size, result.buffer);
  }

  // Drive-ra feltöltés (backup)

  const uploadedDriveId = await uploadPreviewToDrive(
    result.buffer,
    image.original_file_name ?? `image_${imageId}`,
    size,
  );

  // DB frissítése (ha sikerült a feltöltés)
  if (uploadedDriveId) {
    await updateImagePreview(
      imageId,
      size,
      uploadedDriveId,
      result.width,
      result.height,
    );
  }

  console.log(
    `[media-proxy] Generated preview for image ${imageId} (${size}): ${result.width}x${result.height}, ${result.buffer.length} bytes`,
  );

  return new NextResponse(new Uint8Array(result.buffer), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Cache": "MISS",
    },
  });
}
