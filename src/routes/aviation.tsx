import { createFileRoute } from "@tanstack/react-router";
import { WeatherApp } from "@/components/weather/WeatherApp";

function AviationComponent() {
  return <WeatherApp mode="aviation" />;
}

export const Route = createFileRoute("/aviation")({
  head: () => ({
    meta: [
      { title: "Trilok Aviation — Flight Planning & Weather" },
      { name: "description", content: "VFR/IFR airport status, winds aloft, ceiling, visibility, CAPE, and SIGMETs over Indian airspace." },
      { property: "og:title", content: "Trilok Aviation — Flight Planning & Weather" },
      { property: "og:description", content: "Flight planning, aircraft parameters and aviation weather across India." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AviationComponent,
});
