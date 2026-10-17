import { createFileRoute } from "@tanstack/react-router";
import { WeatherApp } from "@/components/weather/WeatherApp";

function MarineComponent() {
  return <WeatherApp mode="marine" />;
}

export const Route = createFileRoute("/marine")({
  head: () => ({
    meta: [
      { title: "Trilok Marine — Sea Conditions & Weather" },
      { name: "description", content: "Wave height, swell, sea surface temperature, port conditions and cyclone alerts across the Arabian Sea and Bay of Bengal." },
      { property: "og:title", content: "Trilok Marine — Sea Conditions & Weather" },
      { property: "og:description", content: "Waves, swell, sea temperatures and marine weather around India." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MarineComponent,
});
