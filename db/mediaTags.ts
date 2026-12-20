import { dbreq } from "./db";
import { UserType } from "./dbreq";
import { gate } from "./permissions";

export type MediaTagTypeName =
  | "year"
  | "event_main"
  | "event_part"
  | "madeBy"
  | "person";

export interface PinnedMediaTag {
  id: number;
  tag_id: number;
  year_tag_id: number;
  event_main_tag_id: number;
}

export interface MediaTagType {
  id: number;
  tag_name: string;
  tag_type: MediaTagTypeName;
}

export interface MediaImageTagRelation {
  id: number;
  media_image_id: number;
  media_image_tag_id: number;
  coordinate1_x: number | null;
  coordinate1_y: number | null;
  coordinate2_x: number | null;
  coordinate2_y: number | null;
}

export interface MediaImageWithTags {
  id: number;
  datetime?: string;
  original_drive_id: string;
  original_file_name?: string;
  color?: string;
  small_preview_drive_id?: string;
  small_preview_width?: number;
  small_preview_height?: number;
  large_preview_drive_id?: string;
  large_preview_width?: number;
  large_preview_height?: number;
  tags: Array<{
    tag_id: number;
    tag_name: string;
    tag_type: MediaTagTypeName;
    coordinate1_x: number | null;
    coordinate1_y: number | null;
    coordinate2_x: number | null;
    coordinate2_y: number | null;
  }>;
}

export interface TagAttachment {
  tag_name: string;
  coordinate1_x?: number | null;
  coordinate1_y?: number | null;
  coordinate2_x?: number | null;
  coordinate2_y?: number | null;
}

// ============ Tag CRUD Operations ============

/**
 * Get all available tags
 */
export async function getAllTags(selfUser: UserType): Promise<MediaTagType[]> {
  gate(selfUser, ["user", "media_view"]);
  return (await dbreq(
    "SELECT * FROM media_images_tags ORDER BY tag_type ASC, tag_name ASC",
  )) as MediaTagType[];
}

export async function getMediaNavigationTags(
  selfUser: UserType,
  yearName?: string,
  eventMainName?: string,
): Promise<MediaTagType[]> {
  gate(selfUser, ["user", "media_view"]);

  if (!yearName) {
    return (await dbreq(
      `SELECT id, tag_name, tag_type
       FROM media_images_tags
       ORDER BY tag_type ASC, id DESC`,
    )) as MediaTagType[];
  }

  if (!eventMainName) {
    return (await dbreq(
      `SELECT
        event_tags.id,
        event_tags.tag_name,
        event_tags.tag_type
      FROM media_images_tags AS event_tags
      JOIN media_images_to_tags AS event_relation
        ON event_relation.media_image_tag_id = event_tags.id
      JOIN media_images AS images
        ON images.id = event_relation.media_image_id
      WHERE EXISTS (
          SELECT 1
          FROM media_images_to_tags AS year_relation
          JOIN media_images_tags AS year_tags
            ON year_tags.id = year_relation.media_image_tag_id
          WHERE year_relation.media_image_id = event_relation.media_image_id
            AND year_tags.tag_type = 'year'
            AND year_tags.tag_name = ?
        )
      GROUP BY event_tags.id, event_tags.tag_name, event_tags.tag_type
      ORDER BY MIN(images.id) DESC, event_tags.id ASC;`,
      [yearName],
    )) as MediaTagType[];
  }

  return (await dbreq(
    `SELECT
        event_parts.id,
        event_parts.tag_name,
        event_parts.tag_type
      FROM media_images_tags AS event_parts
      JOIN media_images_to_tags AS part_relation
        ON part_relation.media_image_tag_id = event_parts.id
      JOIN media_images AS images
        ON images.id = part_relation.media_image_id
      WHERE EXISTS (
          SELECT 1
          FROM media_images_to_tags AS year_relation
          JOIN media_images_tags AS year_tags
            ON year_tags.id = year_relation.media_image_tag_id
          WHERE year_relation.media_image_id = part_relation.media_image_id
            AND year_tags.tag_type = 'year'
            AND year_tags.tag_name = ?
        )
        AND EXISTS (
          SELECT 1
          FROM media_images_to_tags AS event_relation
          JOIN media_images_tags AS event_tags
            ON event_tags.id = event_relation.media_image_tag_id
          WHERE event_relation.media_image_id = part_relation.media_image_id
            AND event_tags.tag_type = 'event_main'
            AND event_tags.tag_name = ?
        )
      GROUP BY event_parts.id, event_parts.tag_name, event_parts.tag_type
      ORDER BY MIN(images.id) DESC, event_parts.id ASC;`,
    [yearName, eventMainName],
  )) as MediaTagType[];
}

export async function getAllEventRelevantTags(
  selfUser: UserType,
  eventTag: string,
): Promise<MediaTagType[]> {
  return getAllRelevantTagsForRequiredTags(selfUser, [eventTag]);
}

export async function getAllRelevantTagsForRequiredTags(
  selfUser: UserType,
  requiredTags: string[],
): Promise<MediaTagType[]> {
  gate(selfUser, ["user", "media_view"]);

  const normalizedTags = Array.from(
    new Set(
      requiredTags.map((tag) => tag.trim().toUpperCase()).filter(Boolean),
    ),
  );
  if (normalizedTags.length === 0) return [];

  const placeholders = normalizedTags.map(() => "?").join(",");

  return (await dbreq(
    `SELECT relevant_tags.id, relevant_tags.tag_name, relevant_tags.tag_type
     FROM (
       SELECT DISTINCT tags.id, tags.tag_name, tags.tag_type
       FROM media_images_tags tags
       JOIN media_images_to_tags relations
         ON relations.media_image_tag_id = tags.id
       WHERE EXISTS (
         SELECT 1
         FROM media_images_to_tags required_rel
         JOIN media_images_tags required_tag
           ON required_tag.id = required_rel.media_image_tag_id
         WHERE required_rel.media_image_id = relations.media_image_id
           AND UPPER(TRIM(required_tag.tag_name)) IN (${placeholders})
         GROUP BY required_rel.media_image_id
         HAVING COUNT(DISTINCT UPPER(TRIM(required_tag.tag_name))) = ?
       )
         AND UPPER(TRIM(tags.tag_name)) NOT IN (${placeholders})
     ) AS relevant_tags
     ORDER BY
       relevant_tags.tag_type ASC,
       relevant_tags.tag_name ASC`,
    [...normalizedTags, normalizedTags.length, ...normalizedTags],
  )) as MediaTagType[];
}

export async function getAllBimunRelevantTags(
  selfUser: UserType,
): Promise<MediaTagType[]> {
  return getAllEventRelevantTags(selfUser, "BIMUN");
}

export async function getAllEnmunRelevantTags(
  selfUser: UserType,
): Promise<MediaTagType[]> {
  return getAllEventRelevantTags(selfUser, "ENMUN");
}

/**
 * Create a new tag (media_admin only)
 */
export async function createTag(
  selfUser: UserType,
  tagName: string,
  tagType: MediaTagTypeName = "event_part",
): Promise<number> {
  gate(selfUser, ["admin", "media_admin"]);

  const result = await dbreq(
    "INSERT INTO media_images_tags (tag_name, tag_type) VALUES (?, ?) ON DUPLICATE KEY UPDATE id = id",
    [tagName, tagType],
  );

  // If it was a duplicate, get the existing ID
  const insertResult = result as { insertId: number };
  if (insertResult.insertId === 0) {
    const existing = (await dbreq(
      "SELECT id FROM media_images_tags WHERE tag_name = ?",
      [tagName],
    )) as { id: number }[];
    return existing[0].id;
  }

  return insertResult.insertId;
}

/**
 * Delete a tag (media_admin only)
 */
export async function deleteTag(
  selfUser: UserType,
  tagId: number,
): Promise<void> {
  gate(selfUser, ["admin", "media_admin"]);
  await dbreq("DELETE FROM media_images_tags WHERE id = ?", [tagId]);
}

/**
 * Update a tag name (media_admin only)
 */
export async function updateTag(
  selfUser: UserType,
  tagId: number,
  newTagName: string,
): Promise<void> {
  gate(selfUser, ["admin", "media_admin"]);
  await dbreq("UPDATE media_images_tags SET tag_name = ? WHERE id = ?", [
    newTagName,
    tagId,
  ]);
}

// ============ Image-Tag Relations ============

/**
 * Get all tags for a specific image
 */
export async function getTagsForImage(
  selfUser: UserType,
  imageId: number,
): Promise<
  Array<{
    tag_id: number;
    tag_name: string;
    tag_type: MediaTagTypeName;
    coordinate1_x: number | null;
    coordinate1_y: number | null;
    coordinate2_x: number | null;
    coordinate2_y: number | null;
  }>
> {
  gate(selfUser, ["user", "media_view"]);
  return (await dbreq(
    `SELECT
      tags.id as tag_id,
      tags.tag_name,
      tags.tag_type,
      relatons.coordinate1_x,
      relatons.coordinate1_y,
      relatons.coordinate2_x,
      relatons.coordinate2_y
    FROM media_images_to_tags relatons
    JOIN media_images_tags tags ON relatons.media_image_tag_id = tags.id
    WHERE relatons.media_image_id = ?`,
    [imageId],
  )) as any[];
}

export async function imageHasTag(
  imageId: number,
  tagName: string,
): Promise<boolean> {
  const rows = (await dbreq(
    `SELECT 1
     FROM media_images_to_tags relations
     JOIN media_images_tags tags
       ON tags.id = relations.media_image_tag_id
     WHERE relations.media_image_id = ?
       AND LOWER(TRIM(tags.tag_name)) = LOWER(TRIM(?))
     LIMIT 1`,
    [imageId, tagName],
  )) as Array<{ 1: number }>;

  return rows.length > 0;
}

/**
 * Attach a tag to an image (media_admin only)
 */
export async function attachTagToImage(
  selfUser: UserType,
  imageId: number,
  tagId: number,
  coordinates?: {
    coordinate1_x?: number | null;
    coordinate1_y?: number | null;
    coordinate2_x?: number | null;
    coordinate2_y?: number | null;
  },
): Promise<void> {
  gate(selfUser, ["admin", "media_admin"]);

  const { coordinate1_x, coordinate1_y, coordinate2_x, coordinate2_y } =
    coordinates || {};

  await dbreq(
    `INSERT INTO media_images_to_tags
      (media_image_id, media_image_tag_id, coordinate1_x, coordinate1_y, coordinate2_x, coordinate2_y)
    VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      coordinate1_x = VALUES(coordinate1_x),
      coordinate1_y = VALUES(coordinate1_y),
      coordinate2_x = VALUES(coordinate2_x),
      coordinate2_y = VALUES(coordinate2_y)`,
    [
      imageId,
      tagId,
      coordinate1_x ?? null,
      coordinate1_y ?? null,
      coordinate2_x ?? null,
      coordinate2_y ?? null,
    ],
  );
}

/**
 * Remove a tag from an image (media_admin only)
 */
export async function removeTagFromImage(
  selfUser: UserType,
  imageId: number,
  tagId: number,
): Promise<void> {
  gate(selfUser, ["admin", "media_admin"]);
  await dbreq(
    "DELETE FROM media_images_to_tags WHERE media_image_id = ? AND media_image_tag_id = ?",
    [imageId, tagId],
  );
}

/**
 * Bulk attach tags to multiple images (media_admin only)
 * Useful for batch tagging operations
 */
export async function bulkAttachTagsToImages(
  selfUser: UserType,
  imageIds: number[],
  tagAttachments: TagAttachment[],
): Promise<{ success: number; failed: number }> {
  gate(selfUser, ["admin", "media_admin"]);

  let success = 0;
  let failed = 0;

  for (const imageId of imageIds) {
    for (const attachment of tagAttachments) {
      try {
        // First, ensure the tag exists
        const tagId = await createTag(selfUser, attachment.tag_name);

        // Then attach it to the image
        await attachTagToImage(selfUser, imageId, tagId, {
          coordinate1_x: attachment.coordinate1_x,
          coordinate1_y: attachment.coordinate1_y,
          coordinate2_x: attachment.coordinate2_x,
          coordinate2_y: attachment.coordinate2_y,
        });
        success++;
      } catch (error) {
        console.error(
          `Failed to attach tag "${attachment.tag_name}" to image ${imageId}:`,
          error,
        );
        failed++;
      }
    }
  }

  return { success, failed };
}

/**
 * Remove all tags from an image (media_admin only)
 */
export async function removeAllTagsFromImage(
  selfUser: UserType,
  imageId: number,
): Promise<void> {
  gate(selfUser, ["admin", "media_admin"]);
  await dbreq("DELETE FROM media_images_to_tags WHERE media_image_id = ?", [
    imageId,
  ]);
}

// ============ Search Operations ============
// @sibosi TODO: Refactor

// 5 perces cache a Szalagavató tag-hez.
let szalagavatoCache: {
  value: MediaImageWithTags[];
  expires: number;
} | null = null;
const SZALAGAVATO_CACHE_TTL = 5 * 60 * 1000; // 5 perc

/**
 * Helper: Batch fetch tags for multiple images in a single query
 */
async function batchFetchTagsForImages(
  images: any[],
): Promise<MediaImageWithTags[]> {
  if (images.length === 0) {
    return [];
  }

  const imageIds = images.map((img) => img.id);
  const placeholders = imageIds.map(() => "?").join(",");

  const allTags = (await dbreq(
    `SELECT
      relatons.media_image_id,
      tags.id as tag_id,
      tags.tag_name,
      tags.tag_type,
      relatons.coordinate1_x,
      relatons.coordinate1_y,
      relatons.coordinate2_x,
      relatons.coordinate2_y
    FROM media_images_to_tags relatons
    JOIN media_images_tags tags ON relatons.media_image_tag_id = tags.id
    WHERE relatons.media_image_id IN (${placeholders})`,
    imageIds,
  )) as any[];

  // Group tags by image ID
  const tagsByImageId = new Map<number, any[]>();
  for (const tag of allTags) {
    const imgId = tag.media_image_id;
    if (!tagsByImageId.has(imgId)) {
      tagsByImageId.set(imgId, []);
    }
    tagsByImageId.get(imgId)!.push({
      tag_id: tag.tag_id,
      tag_name: tag.tag_name,
      tag_type: tag.tag_type,
      coordinate1_x: tag.coordinate1_x,
      coordinate1_y: tag.coordinate1_y,
      coordinate2_x: tag.coordinate2_x,
      coordinate2_y: tag.coordinate2_y,
    });
  }

  // Combine images with their tags
  return images.map((img) => ({
    ...img,
    tags: tagsByImageId.get(img.id) || [],
  }));
}

/**
 * Search images by tags (user access)
 * @param options.tagNames - Filter tags
 * All supplied tags must match.
 * @param options.requiredTag - Tag that must be present on all results (always AND)
 */
export async function searchImagesByTags(
  selfUser: UserType,
  options: {
    tagNames: string[];
    requiredTag?: string | null;
  },
): Promise<MediaImageWithTags[]> {
  gate(selfUser, ["user", "media_view"]);

  const { tagNames, requiredTag } = options;
  // Cache ellenőrzés: Szalagavató tag, üres tagNames.
  if (requiredTag === "Szalagavató" && tagNames.length === 0) {
    const now = Date.now();
    if (szalagavatoCache && szalagavatoCache.expires > now) {
      return szalagavatoCache.value;
    }
  }

  // Ha nincs se requiredTag se filterTags, üres eredmény
  if (!requiredTag && tagNames.length === 0) {
    return [];
  }

  // Ha csak requiredTag van, azt keressük
  if (requiredTag && tagNames.length === 0) {
    const query = `
      SELECT DISTINCT images.*
      FROM media_images images
      JOIN media_images_to_tags relations ON images.id = relations.media_image_id
      JOIN media_images_tags tags ON relations.media_image_tag_id = tags.id
      WHERE tags.tag_name = ?
      ORDER BY images.id DESC
    `;
    const images = (await dbreq(query, [requiredTag])) as any[];
    const result = await batchFetchTagsForImages(images);

    // Cache frissítése Szalagavató tag esetén
    if (requiredTag === "Szalagavató") {
      szalagavatoCache = {
        value: result,
        expires: Date.now() + SZALAGAVATO_CACHE_TTL,
      };
    }

    return result;
  }

  // Ha van requiredTag és filterTags is
  if (requiredTag && tagNames.length > 0) {
    // Először lekérjük a requiredTag-gel rendelkező képeket
    // Aztán szűrjük a filterTags alapján
    const requiredQuery = `
      SELECT DISTINCT images.id
      FROM media_images images
      JOIN media_images_to_tags relations ON images.id = relations.media_image_id
      JOIN media_images_tags tags ON relations.media_image_tag_id = tags.id
      WHERE tags.tag_name = ?
    `;
    const requiredImages = (await dbreq(requiredQuery, [requiredTag])) as {
      id: number;
    }[];

    if (requiredImages.length === 0) {
      return [];
    }

    const requiredIds = requiredImages.map((img) => img.id);
    const idPlaceholders = requiredIds.map(() => "?").join(",");
    const tagPlaceholders = tagNames.map(() => "?").join(",");

    let query: string;
    let params: (string | number)[];

    query = `
      SELECT DISTINCT images.*
      FROM media_images images
      JOIN media_images_to_tags relations ON images.id = relations.media_image_id
      JOIN media_images_tags tags ON relations.media_image_tag_id = tags.id
      WHERE images.id IN (${idPlaceholders})
        AND tags.tag_name IN (${tagPlaceholders})
      GROUP BY images.id
      HAVING COUNT(DISTINCT tags.tag_name) = ?
      ORDER BY images.id DESC
    `;
    params = [...requiredIds, ...tagNames, tagNames.length];

    const images = (await dbreq(query, params)) as any[];
    return await batchFetchTagsForImages(images);
  }

  // Ha csak filterTags van (eredeti logika)
  const placeholders = tagNames.map(() => "?").join(",");

  const query = `
    SELECT DISTINCT images.*
    FROM media_images images
    JOIN media_images_to_tags relations ON images.id = relations.media_image_id
    JOIN media_images_tags tags ON relations.media_image_tag_id = tags.id
    WHERE tags.tag_name IN (${placeholders})
    GROUP BY images.id
    HAVING COUNT(DISTINCT tags.tag_name) = ?
    ORDER BY images.id DESC
  `;

  const images = (await dbreq(query, [...tagNames, tagNames.length])) as any[];

  // Batch fetch tags for all images
  return await batchFetchTagsForImages(images);
}

export async function searchImagesByTagCriteria(
  selfUser: UserType,
  options: {
    includedTagNames: string[];
    excludedTagNames: string[];
    exactMatch?: boolean;
  },
): Promise<MediaImageWithTags[]> {
  gate(selfUser, ["admin", "media_admin"]);

  const includedTagNames = [...new Set(options.includedTagNames)];
  const excludedTagNames = [...new Set(options.excludedTagNames)];
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (includedTagNames.length > 0) {
    const placeholders = includedTagNames.map(() => "?").join(",");
    conditions.push(`(
      SELECT COUNT(DISTINCT included_tags.tag_name)
      FROM media_images_to_tags included_relations
      JOIN media_images_tags included_tags
        ON included_tags.id = included_relations.media_image_tag_id
      WHERE included_relations.media_image_id = images.id
        AND included_tags.tag_name IN (${placeholders})
    ) = ?`);
    params.push(...includedTagNames, includedTagNames.length);
  }

  if (excludedTagNames.length > 0) {
    const placeholders = excludedTagNames.map(() => "?").join(",");
    conditions.push(`NOT EXISTS (
      SELECT 1
      FROM media_images_to_tags excluded_relations
      JOIN media_images_tags excluded_tags
        ON excluded_tags.id = excluded_relations.media_image_tag_id
      WHERE excluded_relations.media_image_id = images.id
        AND excluded_tags.tag_name IN (${placeholders})
    )`);
    params.push(...excludedTagNames);
  }

  if (options.exactMatch) {
    if (includedTagNames.length > 0) {
      const placeholders = includedTagNames.map(() => "?").join(",");
      conditions.push(`NOT EXISTS (
        SELECT 1
        FROM media_images_to_tags exact_relations
        JOIN media_images_tags exact_tags
          ON exact_tags.id = exact_relations.media_image_tag_id
        WHERE exact_relations.media_image_id = images.id
          AND exact_tags.tag_name NOT IN (${placeholders})
      )`);
      params.push(...includedTagNames);
    } else {
      conditions.push(`NOT EXISTS (
        SELECT 1
        FROM media_images_to_tags exact_relations
        WHERE exact_relations.media_image_id = images.id
      )`);
    }
  }

  if (conditions.length === 0) {
    return [];
  }

  const query = `
    SELECT images.*
    FROM media_images images
    WHERE ${conditions.join(" AND ")}
    ORDER BY images.id DESC
  `;
  const images = (await dbreq(query, params)) as any[];
  return batchFetchTagsForImages(images);
}

/**
 * Get all images with their tags (for admin panel) - with pagination
 */
export async function getAllImagesWithTags(
  selfUser: UserType,
  options?: { limit?: number; offset?: number },
): Promise<{ images: MediaImageWithTags[]; total: number; hasMore: boolean }> {
  gate(selfUser, ["admin", "media_admin"]);

  const limit = Math.max(1, Math.min(options?.limit ?? 20, 100)); // Min 1, Max 100
  const offset = Math.max(0, options?.offset ?? 0);

  // Get total count
  const countResult = (await dbreq(
    "SELECT COUNT(*) as total FROM media_images",
  )) as { total: number }[];
  const total = countResult[0]?.total ?? 0;

  // Get paginated images - use LIMIT without parameterization for better compatibility
  const query = `
    SELECT * FROM media_images
    ORDER BY id DESC
    LIMIT ${limit} OFFSET ${offset}
  `;
  const images = (await dbreq(query)) as any[];

  // Batch fetch all tags for these images in one query
  if (images.length === 0) return { images: [], total, hasMore: false };

  const imageIds = images.map((img) => img.id);
  const placeholders = imageIds.map(() => "?").join(",");

  const allTags = (await dbreq(
    `SELECT
      relatons.media_image_id,
      tags.id as tag_id,
      tags.tag_name,
      relatons.coordinate1_x,
      relatons.coordinate1_y,
      relatons.coordinate2_x,
      relatons.coordinate2_y
    FROM media_images_to_tags relatons
    JOIN media_images_tags tags ON relatons.media_image_tag_id = tags.id
    WHERE relatons.media_image_id IN (${placeholders})`,
    imageIds,
  )) as any[];

  // Group tags by image ID
  const tagsByImageId = new Map<number, any[]>();
  for (const tag of allTags) {
    const imgId = tag.media_image_id;
    if (!tagsByImageId.has(imgId)) {
      tagsByImageId.set(imgId, []);
    }
    tagsByImageId.get(imgId)!.push({
      tag_id: tag.tag_id,
      tag_name: tag.tag_name,
      coordinate1_x: tag.coordinate1_x,
      coordinate1_y: tag.coordinate1_y,
      coordinate2_x: tag.coordinate2_x,
      coordinate2_y: tag.coordinate2_y,
    });
  }

  // Combine images with their tags
  const result: MediaImageWithTags[] = images.map((img) => ({
    ...img,
    tags: tagsByImageId.get(img.id) || [],
  }));

  return {
    images: result,
    total,
    hasMore: offset + images.length < total,
  };
}

/**
 * Get image by original filename (for XML import matching)
 */
export async function getImageByOriginalFileName(
  selfUser: UserType,
  fileName: string,
): Promise<{ id: number; original_file_name: string } | null> {
  gate(selfUser, ["admin", "media_admin"]);

  // Match without extension
  const baseFileName = fileName.replace(/\.[^.]+$/, "");

  const images = (await dbreq(
    `SELECT id, original_file_name FROM media_images
     WHERE original_file_name LIKE ? OR original_file_name LIKE ?`,
    [`${baseFileName}.%`, baseFileName],
  )) as { id: number; original_file_name: string }[];

  return images.length > 0 ? images[0] : null;
}

/**
 * Get tag usage statistics (media_admin only)
 */
export async function getTagStats(selfUser: UserType): Promise<
  Array<{
    tag_id: number;
    tag_name: string;
    usage_count: number;
    tag_type: MediaTagTypeName;
  }>
> {
  gate(selfUser, ["admin", "media_admin"]);

  return (await dbreq(`
    SELECT
      tags.id as tag_id,
      tags.tag_name,
      tags.tag_type,
      COUNT(relatons.id) as usage_count
    FROM media_images_tags tags
    LEFT JOIN media_images_to_tags relatons
      ON tags.id = relatons.media_image_tag_id
    GROUP BY tags.id, tags.tag_name, tags.tag_type
    ORDER BY usage_count DESC, tags.tag_name ASC
  `)) as any[];
}

/**
 * Update a tag's type (media_admin only)
 */
export async function updateTagType(
  selfUser: UserType,
  tagId: number,
  tagType: MediaTagTypeName,
): Promise<void> {
  gate(selfUser, ["admin", "media_admin"]);
  await dbreq("UPDATE media_images_tags SET tag_type = ? WHERE id = ?", [
    tagType,
    tagId,
  ]);
}

// TODO: Add tag pinning for years without event_main tags
export async function getPinnedTags(
  selfUser: UserType,
  yearTagId?: number,
  eventMainTagId?: number,
): Promise<PinnedMediaTag[]> {
  gate(selfUser, ["user", "media_view"]);
  let query = "SELECT * FROM media_images_pinned_tags";
  const params: number[] = [];
  if (yearTagId !== undefined || eventMainTagId !== undefined) {
    query += " WHERE year_tag_id = ? AND event_main_tag_id = ?";
    params.push(yearTagId ?? 0, eventMainTagId ?? 0);
  }
  return (await dbreq(query, params)) as PinnedMediaTag[];
}

export async function pinTag(
  selfUser: UserType,
  tagId: number,
  yearTagId: number,
  eventMainTagId: number,
): Promise<void> {
  gate(selfUser, ["admin", "media_admin"]);
  await dbreq(
    `INSERT INTO media_images_pinned_tags (tag_id, year_tag_id, event_main_tag_id)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE tag_id = VALUES(tag_id)`,
    [tagId, yearTagId, eventMainTagId],
  );
}

export async function unpinTag(
  selfUser: UserType,
  tagId: number,
  yearTagId: number,
  eventMainTagId: number,
): Promise<void> {
  gate(selfUser, ["admin", "media_admin"]);
  await dbreq(
    `DELETE FROM media_images_pinned_tags
     WHERE tag_id = ? AND year_tag_id = ? AND event_main_tag_id = ?`,
    [tagId, yearTagId, eventMainTagId],
  );
}
