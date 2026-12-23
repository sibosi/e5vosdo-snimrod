import subgalleryConfig from "./subgalleries.json";

export type SubgalleryLanguage = "en" | "hu";

export interface SubgalleryConfig {
  slug: string;
  title: string;
  description: string;
  requiredTags: string[];
  language: SubgalleryLanguage;
  cookieName: string;
  tokenScope: string;
  passwordEnv: string;
  signingSecretEnv: string;
  trustedTokenEnv: string;
  skipAuthEnv?: string;
  enabled: boolean;
}

export const SUBGALLERIES = (subgalleryConfig as SubgalleryConfig[]).filter(
  (gallery) => gallery.enabled,
);

export function getSubgallery(slug: string): SubgalleryConfig | undefined {
  return SUBGALLERIES.find((gallery) => gallery.slug === slug);
}
