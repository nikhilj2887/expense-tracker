import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Family Finance",
    short_name: "Finance",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#080f1b",
    theme_color: "#101b2b",
    icons: [
      { src: "/finance.svg", sizes: "any", type: "image/svg+xml" },
      ...[192, 512].map((size) => ({
        src: "/finance-icon/" + size,
        sizes: size + "x" + size,
        type: "image/png",
      })),
    ],
  };
}
