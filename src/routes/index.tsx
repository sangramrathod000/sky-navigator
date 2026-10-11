import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Trilok — Weather Intelligence & Navigation" },
      { name: "description", content: "Ground, aviation and marine weather with flight planning and navigation." },
      { property: "og:title", content: "Trilok — Weather Intelligence & Navigation" },
      { property: "og:description", content: "Weather intelligence and navigation across India." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/ground" });
  },
});
