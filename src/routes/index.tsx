import { createFileRoute } from "@tanstack/react-router";
import { Lab } from "@/components/lab/Lab";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "NUCLEUS X — AI Fusion Simulation Lab" },
      { name: "description", content: "Autonomous hive-managed fusion designs, shared power-balance physics and evidence-based discovery reports in a 3D lab." },
      { property: "og:title", content: "NUCLEUS X — AI Fusion Simulation Lab" },
      { property: "og:description", content: "Autonomous hive-managed fusion designs, shared power-balance physics and evidence-based discovery reports in a 3D lab." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Lab,
});
