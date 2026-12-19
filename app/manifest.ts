
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LADYLIBERTY",
    short_name: "LADYLIBERTY",
    description:
      "Your personal space for notes, stories, journaling, and productivity.",
    start_url: "/",
    display: "standalone",
    background_color: "#100b18",
    theme_color: "#100b18",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
