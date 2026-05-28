import { createFileRoute } from "@tanstack/react-router";
import { WeatherApp } from "@/components/weather/WeatherApp";

export const Route = createFileRoute("/ground")({
  head: () => ({
    meta: [
      { title: "Ground Weather — India Weather Intelligence" },
      { name: "description", content: "Real-time temperature, rain, wind, humidity, pressure and AQI across India with 7-day forecasts and IMD alerts." },
    ],
  }),
  component: () => <WeatherApp mode="ground" />,
});
