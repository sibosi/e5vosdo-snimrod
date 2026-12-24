import { getAuth } from "@/db/dbreq";
import { getStarredMediaImageIds, setMediaImageStar } from "@/db/mediaPhotos";
import { gate } from "@/db/permissions";
import { NextRequest, NextResponse } from "next/server";

function getErrorStatus(error: unknown): number {
  return error instanceof Error && error.message === "Permission denied"
    ? 403
    : 500;
}

export async function GET() {
  try {
    const selfUser = await getAuth();
    if (!selfUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const imageIds = await getStarredMediaImageIds(selfUser);
    return NextResponse.json({ imageIds });
  } catch (error) {
    console.error("[media/stars] GET Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: getErrorStatus(error) },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const selfUser = await getAuth();
    if (!selfUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    gate(selfUser, "user");

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("imageId" in body) ||
      typeof body.imageId !== "number" ||
      !Number.isSafeInteger(body.imageId) ||
      body.imageId <= 0 ||
      !("starred" in body) ||
      typeof body.starred !== "boolean"
    ) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const starred = await setMediaImageStar(
      selfUser,
      body.imageId,
      body.starred,
    );
    if (starred === null) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    return NextResponse.json({ starred });
  } catch (error) {
    console.error("[media/stars] POST Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Server error" },
      { status: getErrorStatus(error) },
    );
  }
}
