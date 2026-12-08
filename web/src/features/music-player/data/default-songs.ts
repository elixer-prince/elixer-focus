import type { Song } from "@/features/music-player/types/song";

/**
 * Default playlist songs shown when the user has not added custom songs.
 * These are well-known, long-running YouTube streams suitable for focus.
 */
const recommendedSongs: Array<Omit<Song, "createdAt" | "updatedAt">> = [
  {
    id: "yLOM8R6lbzg",
    title: "Calming White Noise",
    src: "https://www.youtube.com/watch?v=yLOM8R6lbzg",
    isRecommended: true,
  },
  {
    id: "dA--VFiTuDA",
    title: "Ultra Focus Gamma Waves",
    src: "https://www.youtube.com/watch?v=dA--VFiTuDA",
    isRecommended: true,
  },
  {
    id: "sF80I-TQiW0",
    title: "90's Chill Lofi Playlist",
    src: "https://www.youtube.com/watch?v=sF80I-TQiW0",
    isRecommended: true,
  },
  {
    id: "CFGLoQIhmow",
    title: "Lofi Radio (Lofi Girl)",
    src: "https://www.youtube.com/watch?v=CFGLoQIhmow",
    isRecommended: true,
  },
  {
    id: "ihe1QbeGt7U",
    title: "Linkin Park Lofi Mix",
    src: "https://www.youtube.com/watch?v=ihe1QbeGt7U",
    isRecommended: true,
  },
  {
    id: "xVhRsq4ukjo",
    title: "Lofi Reggae Dub Mix",
    src: "https://www.youtube.com/watch?v=xVhRsq4ukjo",
    isRecommended: true,
  },
  {
    id: "JG_tejZUBJ0",
    title: "Island Dream Lofi Mix",
    src: "https://www.youtube.com/watch?v=JG_tejZUBJ0",
    isRecommended: true,
  },
  {
    id: "tDNdF7_xB6Y",
    title: "African Lofi Groovy Mix",
    src: "https://www.youtube.com/watch?v=tDNdF7_xB6Y",
    isRecommended: true,
  },
  {
    id: "uX6jCay0c6I",
    title: "Deep Work Music",
    src: "https://www.youtube.com/watch?v=uX6jCay0c6I",
    isRecommended: true,
  },
  {
    id: "M5QY2_8704o",
    title: "Chillstep Music for Programming",
    src: "https://www.youtube.com/watch?v=M5QY2_8704o",
    isRecommended: false,
  },
];

export const defaultSongs: Song[] = recommendedSongs.map((song) => ({
  ...song,
  createdAt: 0,
  updatedAt: 0,
}));
