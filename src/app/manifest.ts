import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "LifeOS | سیستم مدیریت زندگی",
    short_name: "LifeOS",
    description: "سیستم جامع مدیریت زندگی شخصی؛ آفلاین‌محور با همگام‌سازی دستی",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    dir: "rtl",
    lang: "fa",
    background_color: "#f5f4fb",
    theme_color: "#6d5efc",
    categories: ["productivity", "lifestyle", "finance", "health"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "وظایف", url: "/tasks", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "همگام‌سازی", url: "/sync", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
