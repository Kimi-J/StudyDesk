import React, { useEffect, useRef, useState } from "react";
import { cn, playFlipTick } from "../lib/utils";

export type FlipThemeKey = "sage" | "linen" | "pine" | "mist";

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
    accentColor: string;
  }
> = {
  sage: {
    name: "晨露青瓷",
    cardTop: "bg-[#FFFFFF] text-[#1D2E25]",
    cardBottom: "bg-[#F4F8F5] text-[#24382E]",
    ring: "ring-1 ring-[#2f7d63]/14 shadow-[0_14px_30px_-14px_rgba(34,74,56,0.18)]",
    sublabel: "text-[#5C7769]",
    stageBg: "bg-gradient-to-br from-[#eaf3ed] via-[#f2f7f3] to-[#f8f5ec] text-[#1d2b24]",
    swatch: "bg-[#d6e8dd]",
    isLight: true,
    accentColor: "#2f7d63",
  },
  linen: {
    name: "暖纸书房",
    cardTop: "bg-[#FFFDF9] text-[#2E261E]",
    cardBottom: "bg-[#F6F1E8] text-[#3A3026]",
    ring: "ring-1 ring-[#a38158]/16 shadow-[0_14px_30px_-14px_rgba(88,65,38,0.16)]",
    sublabel: "text-[#826F59]",
    stageBg: "bg-gradient-to-br from-[#f4efe5] via-[#faf7f0] to-[#efe9dc] text-[#2e261e]",
    swatch: "bg-[#efe5d5]",
    isLight: true,
    accentColor: "#b86f2f",
  },
  pine: {
    name: "雨夜松林",
    cardTop: "bg-[#1D2924] text-[#EDF4EF]",
    cardBottom: "bg-[#17211D] text-[#DFEBE3]",
    ring: "ring-1 ring-[#78c9a8]/12 shadow-[0_18px_36px_-14px_rgba(0,0,0,0.6)]",
    sublabel: "text-[#8EA99C]",
    stageBg: "bg-gradient-to-br from-[#121a17] via-[#16201c] to-[#1a221d] text-[#eaf1ec]",
    swatch: "bg-[#1f332a]",
    isLight: false,
    accentColor: "#5cb796",
  },
  mist: {
    name: "晚风晴岚",
    cardTop: "bg-[#202B35] text-[#EEF4FA]",
    cardBottom: "bg-[#1A232C] text-[#E0EAF3]",
    ring: "ring-1 ring-[#86bce3]/14 shadow-[0_18px_36px_-14px_rgba(5,12,20,0.62)]",
    sublabel: "text-[#92A7BA]",
    stageBg: "bg-gradient-to-br from-[#131a21] via-[#18212a] to-[#1c242b] text-[#eaf2f8]",
    swatch: "bg-[#263848]",
    isLight: false,
    accentColor: "#72a9d1",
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
  sm: { box: "w-16 h-20 rounded-lg", text: "text-[2.3rem]" },
  md: { box: "w-28 h-32 sm:w-32 sm:h-36 rounded-xl", text: "text-[4.1rem] sm:text-[4.8rem]" },
  lg: { box: "w-32 h-36 sm:w-44 sm:h-48 lg:w-52 lg:h-56 rounded-xl", text: "text-[4.6rem] sm:text-[6.6rem] lg:text-[7.8rem]" },
  xl: { box: "w-44 h-48 sm:w-56 sm:h-64 lg:w-68 lg:h-76 rounded-2xl", text: "text-[6.2rem] sm:text-[8.4rem] lg:text-[10.4rem]" },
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
      }, 550);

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
  const dotColor = FLIP_THEMES[themeKey].isLight ? "bg-[#5a7567]" : "bg-[#9ab8a8]";
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-0.5 pb-6 sm:px-1.5">
      <span
        className={cn(
          "h-2 w-2 rounded-full transition-opacity duration-500",
          dotColor,
          active ? "opacity-80" : "opacity-20"
        )}
      />
      <span
        className={cn(
          "h-2 w-2 rounded-full transition-opacity duration-500",
          dotColor,
          active ? "opacity-80" : "opacity-20"
        )}
      />
    </div>
  );
};
