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
