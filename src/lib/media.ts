export const mediaTypes = ["image/jpeg", "image/png", "image/webp", "audio/mpeg", "audio/wav", "video/mp4", "video/webm"];
export function maxBytes(type: string) {
  return (type.startsWith("image/") ? 10 : 25) * 1024 * 1024;
}
export type Media = { id: string; original_name: string; mime_type: string; size_bytes: number };
export type GalleryItem = Pick<Media, "id" | "mime_type"> & {
  caption?: string;
  original_name?: string;
  visibility?: "public" | "private";
};

export type MediaBlock = GalleryItem & { slot?: number };
