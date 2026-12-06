import { cookies } from "next/headers";
import { ENMUN_COOKIE_NAME, verifyEnmunToken } from "@/lib/enmunAuth";
import { MediaGallery } from "../bimun/BimunGallery";

export const metadata = {
  title: "ENMUN - Gallery",
  description: "ENMUN photo gallery",
};

export default async function EnmunPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ENMUN_COOKIE_NAME)?.value ?? "";

  return (
    <MediaGallery
      initialAuthenticated={verifyEnmunToken(token)}
      eventTag="ENMUN"
      authEndpoint="/api/auth/enmun"
      relevantTagsMethod="getAllEnmunRelevantTags"
      title="ENMUN"
      description="Enter the password to view the gallery"
    />
  );
}
