"use client";

import React, { useState, useRef, useEffect } from "react";
import { GripHorizontal } from "lucide-react";
import { useSafeAreaInsets } from "@/lib/weather/safeArea";

interface DraggablePanelProps {
  children: React.ReactNode;
  defaultWidth?: number;
  defaultHeight?: number;
  minWidth?: number;
  minHeight?: number;
  maxWidth?: number;
  maxHeight?: number;
  className?: string;
  style?: React.CSSProperties;
  id: string; // Unique identifier for localStorage state persistence (premium feature!)
  hasHeaderDragOnly?: boolean;
  /** Fires with the panel's outer size whenever it mounts or resizes. */
  onSizeChange?: (size: { width: number; height: number }) => void;
}

export function DraggablePanel({
  children,
  defaultWidth,
  defaultHeight,
  minWidth = 180,
  minHeight = 100,
  maxWidth = 600,
  maxHeight = 800,
  className = "",
  style: extraStyle,
  id,
  hasHeaderDragOnly = true,
  onSizeChange,
}: DraggablePanelProps) {
  const insets = useSafeAreaInsets();

  // Load saved position and size from localStorage if available
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(`panel-pos-${id}`);
        if (saved) return JSON.parse(saved);
      } catch (e) {
        console.error("Error loading panel position", e);
      }
    }
    return { x: 0, y: 0 };
  });

  const [size, setSize] = useState<{ width: number; height: number } | null>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(`panel-size-${id}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            width: Math.min(parsed.width, window.innerWidth - 16),
            height: Math.min(parsed.height, window.innerHeight - 80)
          };
        }
      } catch (e) {
        console.error("Error loading panel size", e);
      }
    }
    if (defaultWidth && typeof window !== "undefined") {
      return {
        width: Math.min(defaultWidth, window.innerWidth - 16),
        height: Math.min(defaultHeight || 300, window.innerHeight - 80)
      };
    }
    return defaultWidth ? { width: defaultWidth, height: defaultHeight || 300 } : null;
  });

  const panelRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; posX: number; posY: number } | null>(null);
  const resizeStartRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);

  // Save position to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(`panel-pos-${id}`, JSON.stringify(position));
    } catch (e) {}
  }, [position, id]);

  // Keep panel inside viewport on window resize or initial load
  useEffect(() => {
    const clampToViewport = () => {
      if (!panelRef.current) return;
      const rect = panelRef.current.getBoundingClientRect();
      const baseLeft = rect.left - position.x;
      const baseTop = rect.top - position.y;
      const baseRight = rect.right - position.x;
      const baseBottom = rect.bottom - position.y;

      const leftMargin = Math.max(8, insets.left + 8);
      const rightMargin = Math.max(8, insets.right + 8);
      const topMargin = Math.max(8, insets.top + 8);
      const bottomMargin = Math.max(8, insets.bottom + 8);

      const minX = leftMargin - baseLeft;
      const maxX = (window.innerWidth - rightMargin) - baseRight;
      const minY = topMargin - baseTop;
      const maxY = (window.innerHeight - bottomMargin) - baseBottom;

      const clampedX = Math.min(Math.max(position.x, minX), maxX);
      const clampedY = Math.min(Math.max(position.y, minY), maxY);

      if (clampedX !== position.x || clampedY !== position.y) {
        setPosition({ x: clampedX, y: clampedY });
      }
    };

    clampToViewport();
    window.addEventListener("resize", clampToViewport);
    return () => window.removeEventListener("resize", clampToViewport);
  }, [position, insets]);

  // Save size to localStorage
  useEffect(() => {
    if (size) {
      try {
        localStorage.setItem(`panel-size-${id}`, JSON.stringify(size));
      } catch (e) {}
    }
  }, [size, id]);

  // Report outer size via ResizeObserver so neighbors can avoid overlap.
  useEffect(() => {
    if (!onSizeChange || !panelRef.current || typeof ResizeObserver === "undefined") return;
    const el = panelRef.current;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      onSizeChange({ width: r.width, height: r.height });
    });
    ro.observe(el);
    const r = el.getBoundingClientRect();
    onSizeChange({ width: r.width, height: r.height });
    return () => ro.disconnect();
  }, [onSizeChange]);

  // Handle dragging
  const handleDragStart = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    // If it's a mouse event, only drag with left click
    if ("button" in e && e.button !== 0) return;

    // Don't drag if clicking buttons, inputs, or select elements
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("input") || target.closest("select") || target.closest("a") || target.closest("[role='button']")) {
      return;
    }

    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

    dragStartRef.current = {
      x: clientX,
      y: clientY,
      posX: position.x,
      posY: position.y,
    };

    if ("touches" in e) {
      window.addEventListener("touchmove", handleDragMove, { passive: false });
      window.addEventListener("touchend", handleDragEnd);
    } else {
      window.addEventListener("mousemove", handleDragMove);
      window.addEventListener("mouseup", handleDragEnd);
    }
  };

  const handleDragMove = (e: MouseEvent | TouchEvent) => {
    if (!dragStartRef.current) return;

    // Prevent default scrolling on touch devices during drag
    if (e.cancelable) {
      e.preventDefault();
    }

    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

    const dx = clientX - dragStartRef.current.x;
    const dy = clientY - dragStartRef.current.y;

    // Calculate new position
    let newX = dragStartRef.current.posX + dx;
    let newY = dragStartRef.current.posY + dy;

    // Restrict within viewport boundaries so panel NEVER goes off-screen
    if (panelRef.current && dragStartRef.current) {
      const rect = panelRef.current.getBoundingClientRect();
      const baseLeft = rect.left - dragStartRef.current.posX;
      const baseTop = rect.top - dragStartRef.current.posY;
      const baseRight = rect.right - dragStartRef.current.posX;
      const baseBottom = rect.bottom - dragStartRef.current.posY;

      const leftMargin = Math.max(8, insets.left + 8);
      const rightMargin = Math.max(8, insets.right + 8);
      const topMargin = Math.max(8, insets.top + 8);
      const bottomMargin = Math.max(8, insets.bottom + 8);

      const minX = leftMargin - baseLeft;
      const maxX = (window.innerWidth - rightMargin) - baseRight;
      const minY = topMargin - baseTop;
      const maxY = (window.innerHeight - bottomMargin) - baseBottom;

      newX = Math.min(Math.max(newX, minX), maxX);
      newY = Math.min(Math.max(newY, minY), maxY);
    }

    setPosition({ x: newX, y: newY });
  };

  const handleDragEnd = () => {
    dragStartRef.current = null;
    window.removeEventListener("mousemove", handleDragMove);
    window.removeEventListener("mouseup", handleDragEnd);
    window.removeEventListener("touchmove", handleDragMove);
    window.removeEventListener("touchend", handleDragEnd);
  };

  // Handle resizing
  const handleResizeStart = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();

    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

    let initialWidth = 240;
    let initialHeight = 300;

    if (panelRef.current) {
      const rect = panelRef.current.getBoundingClientRect();
      initialWidth = rect.width;
      initialHeight = rect.height;
    }

    resizeStartRef.current = {
      x: clientX,
      y: clientY,
      width: size?.width || initialWidth,
      height: size?.height || initialHeight,
    };

    if ("touches" in e) {
      window.addEventListener("touchmove", handleResizeMove, { passive: false });
      window.addEventListener("touchend", handleResizeEnd);
    } else {
      window.addEventListener("mousemove", handleResizeMove);
      window.addEventListener("mouseup", handleResizeEnd);
    }
  };

  const handleResizeMove = (e: MouseEvent | TouchEvent) => {
    if (!resizeStartRef.current) return;

    if (e.cancelable) {
      e.preventDefault();
    }

    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;

    const dx = clientX - resizeStartRef.current.x;
    const dy = clientY - resizeStartRef.current.y;

    const maxW = Math.min(maxWidth, window.innerWidth - 16);
    const maxH = Math.min(maxHeight, window.innerHeight - 80);
    const newWidth = Math.max(Math.min(minWidth, window.innerWidth - 16), Math.min(maxW, resizeStartRef.current.width + dx));
    const newHeight = Math.max(Math.min(minHeight, window.innerHeight - 80), Math.min(maxH, resizeStartRef.current.height + dy));

    setSize({ width: newWidth, height: newHeight });
  };

  const handleResizeEnd = () => {
    resizeStartRef.current = null;
    window.removeEventListener("mousemove", handleResizeMove);
    window.removeEventListener("mouseup", handleResizeEnd);
    window.removeEventListener("touchmove", handleResizeMove);
    window.removeEventListener("touchend", handleResizeEnd);
  };

  // Clean up listeners on unmount
  useEffect(() => {
    return () => {
      window.removeEventListener("mousemove", handleDragMove);
      window.removeEventListener("mouseup", handleDragEnd);
      window.removeEventListener("touchmove", handleDragMove);
      window.removeEventListener("touchend", handleDragEnd);
      window.removeEventListener("mousemove", handleResizeMove);
      window.removeEventListener("mouseup", handleResizeEnd);
      window.removeEventListener("touchmove", handleResizeMove);
      window.removeEventListener("touchend", handleResizeEnd);
    };
  }, []);

  const style: React.CSSProperties = {
    ...extraStyle,
    transform: `translate(${position.x}px, ${position.y}px)`,
    transition: dragStartRef.current ? "none" : "transform 0.1s ease-out",
    pointerEvents: "all",
  };

  if (size) {
    style.width = `${size.width}px`;
    style.height = `${size.height}px`;
  }

  // Double-tap or double-click to reset position (extremely premium feature!)
  const handleReset = () => {
    setPosition({ x: 0, y: 0 });
    if (defaultWidth) {
      setSize({ width: defaultWidth, height: defaultHeight || 300 });
    } else {
      setSize(null);
    }
  };

  return (
    <div
      ref={panelRef}
      style={style}
      className={`group/panel flex flex-col ${className}`}
    >
      {/* Tiny sleek Drag Handle Grip for visual clarity */}
      <div
        onMouseDown={handleDragStart}
        onTouchStart={handleDragStart}
        onDoubleClick={handleReset}
        className="h-3 w-full flex items-center justify-center cursor-move bg-muted/30 hover:bg-muted/60 active:bg-muted/80 rounded-t-xl transition-all duration-150 shrink-0"
        title="Double-click to reset panel position & size"
      >
        <GripHorizontal className="h-2.5 w-6 text-muted-foreground/35 group-hover/panel:text-muted-foreground/70 transition-colors" />
      </div>

      {/* Main Panel Content Container */}
      <div className="flex-1 flex flex-col overflow-y-auto panel-scroll min-h-0">
        {children}
      </div>

      {/* Modern interactive Resize handle at bottom-right */}
      <div
        onMouseDown={handleResizeStart}
        onTouchStart={handleResizeStart}
        className="absolute bottom-0.5 right-0.5 w-4 h-4 cursor-se-resize flex items-end justify-end pointer-events-auto z-[2000]"
        title="Drag to resize panel"
      >
        <svg
          width="8"
          height="8"
          viewBox="0 0 8 8"
          className="text-muted-foreground/40 group-hover/panel:text-aviation/60 transition-colors m-0.5"
        >
          <path
            d="M6 0 L8 0 L8 8 L0 8 L0 6 L4 6 L4 4 L6 4 Z"
            fill="currentColor"
            opacity="0.7"
          />
        </svg>
      </div>
    </div>
  );
}
