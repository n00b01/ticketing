import { migratedImageKeys } from "@/lib/migrated-image-keys";

const publicImagesPrefix = "/storage/v1/object/public/images/";

/** Use the local public copy for migrated Supabase images, otherwise retain the original URL. */
export function resolveImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return url;

  try {
    const imageUrl = new URL(url);
    if (imageUrl.origin !== new URL(supabaseUrl).origin) return url;
    const prefixIndex = imageUrl.pathname.indexOf(publicImagesPrefix);
    if (prefixIndex === -1) return url;

    const key = decodeURIComponent(imageUrl.pathname.slice(prefixIndex + publicImagesPrefix.length));
    if (!migratedImageKeys.has(key)) return url;

    return `/images/${key.split("/").map(encodeURIComponent).join("/")}`;
  } catch {
    return url;
  }
}
