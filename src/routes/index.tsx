import { createFileRoute } from "@tanstack/react-router";
import { Lab } from "@/components/lab/Lab";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "NUCLEUS X — AI Fusion Simulation Lab" },
      { name: "description", content: "Interactive 3D tokamak fusion simulator with live physics and AI scientist assistants." },
      { property: "og:title", content: "NUCLEUS X — AI Fusion Simulation Lab" },
      { property: "og:description", content: "Interactive 3D tokamak fusion simulator with live physics and AI scientist assistants." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Lab,
});
