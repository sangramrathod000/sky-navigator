import { createFileRoute } from "@tanstack/react-router";
import { WeatherApp } from "@/components/weather/WeatherApp";

function MarineComponent() {
  return <WeatherApp mode="marine" />;
}

export const Route = createFileRoute("/marine")({
  head: () => ({
    meta: [
      { title: "Marine Weather — India Weather Intelligence" },
      { name: "description", content: "Wave height, swell, sea surface temperature, port conditions and cyclone alerts across the Arabian Sea and Bay of Bengal." },
    ],
  }),
  component: MarineComponent,
});
