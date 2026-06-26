import { createFileRoute } from "@tanstack/react-router";
import { WeatherApp } from "@/components/weather/WeatherApp";

function AviationComponent() {
  return <WeatherApp mode="aviation" />;
}

export const Route = createFileRoute("/aviation")({
  head: () => ({
    meta: [
      { title: "Aviation Weather — India Weather Intelligence" },
      { name: "description", content: "VFR/IFR airport status, winds aloft, ceiling, visibility, CAPE, and SIGMETs over Indian airspace." },
    ],
  }),
  component: AviationComponent,
});
