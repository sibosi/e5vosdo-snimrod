import { NextResponse } from "next/server";
import { getAuth } from "@/db/dbreq";
import { gate } from "@/db/permissions";
import { clearAllCacheFiles } from "@/lib/mediaCache";
import { isOperationRunning } from "@/lib/globalProgress";

export async function POST() {
  try {
    const selfUser = await getAuth();
    if (!selfUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    gate(selfUser, ["admin", "media_admin"]);

    if (isOperationRunning()) {
      return NextResponse.json(
        { error: "Media operation already in progress" },
        { status: 409 },
      );
    }

    const result = clearAllCacheFiles();
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    console.error("[admin/media/cache-clear] Error:", error);
    return NextResponse.json(
      { error: error.message || "Server error" },
      { status: error.message === "Permission denied" ? 403 : 500 },
    );
  }
}
