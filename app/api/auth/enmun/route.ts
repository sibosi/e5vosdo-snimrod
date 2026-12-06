import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  ENMUN_COOKIE_MAX_AGE,
  ENMUN_COOKIE_NAME,
  generateEnmunToken,
  verifyEnmunToken,
  verifyEnmunTrustedToken,
} from "@/lib/enmunAuth";

const ENMUN_PASSWORD = process.env.ENMUN_SECRET;

async function setEnmunCookie() {
  const cookieStore = await cookies();
  cookieStore.set(ENMUN_COOKIE_NAME, generateEnmunToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ENMUN_COOKIE_MAX_AGE,
    path: "/",
  });
}

export async function POST(request: NextRequest) {
  if (!ENMUN_PASSWORD) {
    return NextResponse.json(
      { success: false, error: "ENMUN hozzáférés nincs beállítva" },
      { status: 503 },
    );
  }

  try {
    const body = await request.json();
    if (body?.password !== ENMUN_PASSWORD) {
      return NextResponse.json(
        { success: false, error: "Hibás jelszó" },
        { status: 401 },
      );
    }

    await setEnmunCookie();
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { success: false, error: "Szerver hiba" },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  const trustedToken = request.nextUrl.searchParams.get("trustedToken");
  if (verifyEnmunTrustedToken(trustedToken ?? undefined)) {
    await setEnmunCookie();
    return NextResponse.json({ authenticated: true });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(ENMUN_COOKIE_NAME)?.value ?? "";
  return NextResponse.json({ authenticated: verifyEnmunToken(token) });
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete(ENMUN_COOKIE_NAME);
  return NextResponse.json({ success: true });
}
