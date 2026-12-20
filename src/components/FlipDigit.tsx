import React, { useEffect, useRef, useState } from "react";
import { cn, playFlipTick } from "../lib/utils";

export type FlipThemeKey = "obsidian" | "paper" | "slate" | "moss";

export const FLIP_THEMES: Record<
  FlipThemeKey,
  {
    name: string;
    cardTop: string;
    cardBottom: string;
    ring: string;
    sublabel: string;
    stageBg: string;
    swatch: string;
    isLight: boolean;
  }
> = {
  obsidian: {
    name: "墨黑哑光",
    cardTop: "bg-[#191A1E] text-[#F2F2F0]",
    cardBottom: "bg-[#141518] text-[#E6E6E3]",
    ring: "ring-1 ring-white/[0.08] shadow-[0_14px_32px_-12px_rgba(0,0,0,0.65)]",
    sublabel: "text-[#9A9CA4]",
    stageBg: "bg-[#0D0E10] text-[#EDEDEE]",
    swatch: "bg-[#191A1E]",
    isLight: false,
  },
  paper: {
    name: "素纸象牙",
    cardTop: "bg-[#FFFFFF] text-[#18181B]",
    cardBottom: "bg-[#F5F4F0] text-[#1F1F24]",
    ring: "ring-1 ring-black/[0.08] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.14)]",
    sublabel: "text-[#8A8A93]",
    stageBg: "bg-[#F0EFEA] text-[#18181B]",
    swatch: "bg-[#F5F4F0]",
    isLight: true,
  },
  slate: {
    name: "石板深灰",
    cardTop: "bg-[#23252A] text-[#F1F2F4]",
    cardBottom: "bg-[#1D1F24] text-[#E4E6EA]",
    ring: "ring-1 ring-white/[0.08] shadow-[0_14px_32px_-12px_rgba(0,0,0,0.55)]",
    sublabel: "text-[#9DA1AA]",
    stageBg: "bg-[#15171A] text-[#EDEDEE]",
    swatch: "bg-[#2D3037]",
    isLight: false,
  },
  moss: {
    name: "松烟墨绿",
    cardTop: "bg-[#17211D] text-[#EAEFE9]",
    cardBottom: "bg-[#121B17] text-[#DDE5DC]",
    ring: "ring-1 ring-white/[0.07] shadow-[0_14px_32px_-12px_rgba(0,0,0,0.62)]",
    sublabel: "text-[#90A39A]",
    stageBg: "bg-[#0D1311] text-[#EAEFE9]",
    swatch: "bg-[#1C2A24]",
    isLight: false,
  },
};

interface FlipCardProps {
  value: string;
  label?: string;
  themeKey: FlipThemeKey;
  size?: "sm" | "md" | "lg" | "xl";
  enableTickSound?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<FlipCardProps["size"]>, { box: string; text: string }> = {
  sm: { box: "w-16 h-20 rounded-md", text: "text-[2.3rem]" },
  md: { box: "w-28 h-32 sm:w-32 sm:h-36 rounded-lg", text: "text-[4.1rem] sm:text-[4.8rem]" },
  lg: { box: "w-32 h-36 sm:w-44 sm:h-48 lg:w-52 lg:h-56 rounded-[10px]", text: "text-[4.6rem] sm:text-[6.6rem] lg:text-[7.8rem]" },
  xl: { box: "w-44 h-48 sm:w-56 sm:h-64 lg:w-68 lg:h-76 rounded-xl", text: "text-[6.2rem] sm:text-[8.4rem] lg:text-[10.4rem]" },
};

export const FlipCard: React.FC<FlipCardProps> = React.memo(
  ({ value, label, themeKey, size = "lg", enableTickSound = false }) => {
    const [state, setState] = useState({
      current: value,
      previous: value,
      flipKey: 0,
      animating: false,
    });

    const timeoutRef = useRef<number | null>(null);

    useEffect(() => {
      if (value === state.current) return;
      if (enableTickSound) playFlipTick();

      setState((prev) => ({
        current: value,
        previous: prev.current,
        flipKey: prev.flipKey + 1,
        animating: true,
      }));

      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => {
        setState((prev) => ({
          ...prev,
          previous: prev.current,
          animating: false,
        }));
      }, 540);

      return () => {
        if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value]);

    const t = FLIP_THEMES[themeKey];
    const sz = SIZE_CLASSES[size];

    return (
      <div className="flex flex-col items-center gap-2.5">
        <div className={cn("flip-unit", sz.box, t.ring)}>
          <div className={cn("flip-half flip-half-top", t.cardTop)}>
            <span className={cn("flip-digit-text", sz.text)}>{state.current}</span>
          </div>

          <div className={cn("flip-half flip-half-bottom", t.cardBottom)}>
            <span className={cn("flip-digit-text", sz.text)}>
              {state.animating ? state.previous : state.current}
            </span>
          </div>

          {state.animating && (
            <div
              key={`top-${state.flipKey}`}
              className={cn("flip-half flip-half-top flip-flap-top", t.cardTop)}
            >
              <span className={cn("flip-digit-text", sz.text)}>{state.previous}</span>
            </div>
          )}

          {state.animating && (
            <div
              key={`bot-${state.flipKey}`}
              className={cn("flip-half flip-half-bottom flip-flap-bottom", t.cardBottom)}
            >
              <span className={cn("flip-digit-text", sz.text)}>{state.current}</span>
            </div>
          )}

          <div className="flip-hinge" />
        </div>

        {label && (
          <span className={cn("font-mono text-[10px] font-medium tracking-[0.24em] uppercase", t.sublabel)}>
            {label}
          </span>
        )}
      </div>
    );
  }
);

FlipCard.displayName = "FlipCard";

export const FlipSeparator: React.FC<{ active?: boolean; themeKey: FlipThemeKey }> = ({
  active = true,
  themeKey,
}) => {
  const dotColor = FLIP_THEMES[themeKey].isLight ? "bg-zinc-400" : "bg-white/30";
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-0.5 pb-6 sm:px-1.5">
      <span
        className={cn(
          "h-2 w-2 rounded-full transition-opacity duration-500",
          dotColor,
          active ? "opacity-90" : "opacity-20"
        )}
      />
      <span
        className={cn(
          "h-2 w-2 rounded-full transition-opacity duration-500",
          dotColor,
          active ? "opacity-90" : "opacity-20"
        )}
      />
    </div>
  );
};
