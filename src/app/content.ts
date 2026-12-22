import { samplePosts } from "./sample-posts";

const originalEntries = [
  {
    slug: "a-home-for-the-little-things",
    date: "22 Dec", title: "A home for the little things", folder: "Professional", blog: true,
    body: "I started Side Notes with a pink grid and a stack of imaginary Polaroids. The hardest part so far? Getting the paper to look like someone actually tore it by hand.",
  },
  {
    slug: "the-lamp-stays-on",
    date: "18 Dec", title: "The lamp stays on", folder: "Everyday", blog: false,
    body: "I moved the little orange lamp next to my books. Now the whole corner looks like the last five minutes of a sunset.",
  },
  {
    slug: "messy-notebooks",
    date: "14 Dec", title: "In defence of messy notebooks", folder: "Writing", blog: true,
    body: "I found a grocery list in the middle of an old journal. I barely remember the week I wrote about, but I remember exactly which shop sold those peaches.",
  },
  {
    slug: "one-more-song",
    date: "09 Dec", title: "One more song", folder: "Everyday", blog: false,
    body: "I let the record play to the very end today. The kitchen was clean three songs ago.",
  },
];

export const entries = [...originalEntries, ...samplePosts];
export const folders = ["Everyday", "Writing", "Professional", ...samplePosts.map(post => post.folder)];
export const photos = [
  { name: "lamp", description: "Warm lamp beside a stack of books" },
  { name: "diary", description: "A handwritten journal and pink pen" },
  { name: "desk", description: "Late night coding with a mug of tea" },
] as const;

const sampleRoll = [
  ["tulips", "Pink tulips in a sunny window", "spring light"],
  ["bicycle", "A bicycle outside a café", "café stop"],
  ["cake", "A slice of strawberry cake", "sweet tooth"],
  ["train", "Green hills through a train window", "window seat"],
  ["vinyl", "A pink record player", "side B"],
  ["cat", "An orange cat asleep in a chair", "nap time"],
  ["bookshop", "Shelves in an old bookshop", "lost in books"],
  ["sunset", "Sunset over ocean waves", "golden hour"],
  ["phone", "A red rotary phone", "call me"],
];

export const galleryPhotos = [
  ...photos,
  ...sampleRoll.map(([name, description, caption], index) => ({
    name, description, caption, index,
  })),
];
