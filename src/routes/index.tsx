import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    let target = "/aviation";
    try {
      if (typeof window !== "undefined") {
        const saved = localStorage.getItem("trilok.lastMode");
        if (saved === "aviation" || saved === "marine" || saved === "ground") {
          target = `/${saved}`;
        }
      }
    } catch {}
    throw redirect({ to: target as any });
  },
});
