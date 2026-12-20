import { auth } from "@/auth";
import { cookies } from "next/headers";
import { getSubgallery } from "@/config/subgalleries";
import { verifySubgalleryToken } from "@/lib/subgalleryAuth";
import PleaseLogin from "@/app/(e5vosdo)/me/redirectToLogin";
import PhotoGridWrapper from "../PhotoGridWrapper";
import SubgalleryGallery from "../SubgalleryGallery";

type PageProps = {
  params: Promise<{ requiredTag: string }>;
};

export async function generateMetadata({ params }: PageProps) {
  const { requiredTag } = await params;
  const gallery = getSubgallery(requiredTag);
  return gallery
    ? { title: gallery.title, description: gallery.description }
    : { title: "Media gallery" };
}

const MediaPage = async ({ params }: PageProps) => {
  const { requiredTag } = await params;
  const gallery = getSubgallery(requiredTag);

  if (gallery) {
    const cookieStore = await cookies();
    const initialAuthenticated = verifySubgalleryToken(
      gallery,
      cookieStore.get(gallery.cookieName)?.value,
    );
    const session = await auth();
    const skipAuth = Boolean(
      gallery.skipAuthEnv && process.env[gallery.skipAuthEnv] === "true",
    );

    return (
      <SubgalleryGallery
        initialAuthenticated={
          initialAuthenticated || Boolean(session?.user?.email)
        }
        skipAuth={skipAuth}
        requiredTags={gallery.requiredTags}
        authEndpoint={`/api/auth/subgallery/${gallery.slug}`}
        title={gallery.title}
        description={gallery.description}
        language={gallery.language}
      />
    );
  }

  const { getAuth } = await import("@/db/dbreq");
  const selfUser = await getAuth();
  if (!selfUser) return <PleaseLogin />;

  const initialTags = decodeURIComponent(requiredTag)
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

  return (
    <div className="flex flex-col">
      {/*
      <Link
        href="/media/szalagavato"
        className="mx-auto w-full max-w-lg justify-center rounded-xl bg-selfsecondary-300 px-3 py-2 text-sm text-foreground"
      >
        <span className="text-center">Szalagavatós képek megtekintése ➜</span>
      </Link>
      */}
      <PhotoGridWrapper initialTags={initialTags} />
    </div>
  );
};

export default MediaPage;
