import type { ReelItem } from "../src/types.ts";

type Photo = { filename: string; alt: string };
const sequence: Array<[string, Photo?]> = [
  ["01"],
  ["02", { filename: "Snapchat-1992401176.jpg", alt: "Two people in a festive photo booth framed by a big red bow." }],
  ["03"],
  ["04"],
  ["05"],
  ["06"],
  ["07", { filename: "Screenshot_20260625_193358_X.jpg", alt: "Two people hold up phones showing animal faces across a dinner table." }],
  ["08"],
  ["09"],
  ["10"],
  ["11"],
  ["12", { filename: "Snapchat-2078614854.jpg", alt: "Two people lean together at a table." }],
  ["13"],
  ["14"],
  ["15"],
  ["16"],
  ["17"],
  ["18"],
];

export const kindOfDaysCover = "kind-days-cover";
export const kindOfDaysMedia: Record<string, { pathname: string; contentType: string }> = {
  [kindOfDaysCover]: { pathname: "our-kind-of-days/cover.jpg", contentType: "image/jpeg" },
};
export const kindOfDays: ReelItem[] = sequence.map(([id, photo]) => {
  const mediaId = "kind-days-" + id;
  if (photo) {
    kindOfDaysMedia[mediaId] = { pathname: "our-kind-of-days/" + photo.filename, contentType: "image/jpeg" };
    return { kind: "photo", mediaId, alt: photo.alt };
  }
  const posterId = mediaId + "-poster";
  const pathname = "our-kind-of-days/reel/" + mediaId;
  kindOfDaysMedia[mediaId] = { pathname: pathname + ".mp4", contentType: "video/mp4" };
  kindOfDaysMedia[posterId] = { pathname: pathname + ".jpg", contentType: "image/jpeg" };
  return { kind: "video", mediaId, posterId };
});
