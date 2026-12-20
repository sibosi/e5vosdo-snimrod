import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { cookies } from "next/headers";
import { getSubgallery } from "@/config/subgalleries";
import {
  generateSubgalleryToken,
  SUBGALLERY_COOKIE_MAX_AGE,
  verifySubgalleryTrustedToken,
  verifySubgalleryToken,
} from "@/lib/subgalleryAuth";

type RouteContext = { params: Promise<{ slug: string }> };

async function setGalleryCookie(slug: string) {
  const gallery = getSubgallery(slug);
  if (!gallery) return false;

  const token = generateSubgalleryToken(gallery);
  if (!token) return false;

  const cookieStore = await cookies();
  cookieStore.set(gallery.cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SUBGALLERY_COOKIE_MAX_AGE,
    path: "/",
  });
  return true;
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { slug } = await params;
  const gallery = getSubgallery(slug);
  if (!gallery) {
    return NextResponse.json({ error: "Unknown subgallery" }, { status: 404 });
  }

  const trustedToken = request.nextUrl.searchParams.get("trustedToken");
  if (verifySubgalleryTrustedToken(gallery, trustedToken)) {
    const cookieSet = await setGalleryCookie(slug);
    return NextResponse.json(
      { authenticated: cookieSet },
      {
        status: cookieSet ? 200 : 503,
      },
    );
  }

  const cookieStore = await cookies();
  if (
    verifySubgalleryToken(gallery, cookieStore.get(gallery.cookieName)?.value)
  ) {
    return NextResponse.json({ authenticated: true });
  }

  const session = await auth();
  if (session?.user?.email) {
    const cookieSet = await setGalleryCookie(slug);
    return NextResponse.json(
      { authenticated: cookieSet },
      {
        status: cookieSet ? 200 : 503,
      },
    );
  }

  return NextResponse.json({ authenticated: false });
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { slug } = await params;
  const gallery = getSubgallery(slug);
  if (!gallery) {
    return NextResponse.json({ error: "Unknown subgallery" }, { status: 404 });
  }

  const expectedPassword = process.env[gallery.passwordEnv];
  if (!expectedPassword) {
    return NextResponse.json(
      { success: false, error: "Subgallery access is not configured" },
      { status: 503 },
    );
  }

  let body: { password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body" },
      { status: 400 },
    );
  }

  if (body.password !== expectedPassword) {
    return NextResponse.json(
      { success: false, error: "Incorrect password" },
      { status: 401 },
    );
  }

  const cookieSet = await setGalleryCookie(slug);
  if (!cookieSet) {
    return NextResponse.json(
      { success: false, error: "Subgallery signing secret is not configured" },
      { status: 503 },
    );
  }
  return NextResponse.json({ success: true });
}

export async function DELETE(_: NextRequest, { params }: RouteContext) {
  const { slug } = await params;
  const gallery = getSubgallery(slug);
  if (!gallery) {
    return NextResponse.json({ error: "Unknown subgallery" }, { status: 404 });
  }

  const cookieStore = await cookies();
  cookieStore.delete(gallery.cookieName);
  return NextResponse.json({ success: true });
}
