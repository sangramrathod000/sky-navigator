import { createFileRoute } from "@tanstack/react-router";
import { WeatherApp } from "@/components/weather/WeatherApp";

function GroundComponent() {
  return <WeatherApp mode="ground" />;
}

export const Route = createFileRoute("/ground")({
  head: () => ({
    meta: [
      { title: "Trilok Ground — Weather & Forecasts" },
      { name: "description", content: "Real-time temperature, rain, wind, humidity, pressure and AQI across India with 7-day forecasts and IMD alerts." },
      { property: "og:title", content: "Trilok Ground — Weather & Forecasts" },
      { property: "og:description", content: "Local weather, air quality and forecasts across India." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GroundComponent,
});
