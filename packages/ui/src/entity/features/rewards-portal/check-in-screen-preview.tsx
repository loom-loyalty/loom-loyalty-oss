import { QrCode } from "lucide-react";
import * as React from "react";

import { cn } from "../../../lib/utils";
import {
  CHECK_IN_BLACK,
  CHECK_IN_WHITE,
  checkInSceneBackground,
  checkInScreenCopy,
  checkInTextColor,
} from "./check-in-screen-rules";

/**
 * A scaled preview of the color check-in kiosk (`apps/portal-terminal/src/kiosk`), for the dashboard's "Check-in screen"
 * editor. It mirrors the kiosk's layout, scene colors, black-or-white text and wording; the QR is a placeholder. The
 * wording, colors and fonts come from `check-in-screen-rules.ts`, which the kiosk's own tests hold to the device.
 */

export type CheckInPreviewLanguage = "en" | "es";
export type CheckInPreviewOrientation = "portrait" | "landscape";

export interface CheckInScreenPreviewProps {
  orientation: CheckInPreviewOrientation;
  language: CheckInPreviewLanguage;
  programName: string;
  /** PUNCH, POINTS or BOTH; anything else reads as PUNCH, as on the screen. */
  programMode: string;
  brandColor?: string | null;
  /** @deprecated Ignored: every scene uses the brand color. */
  accentColor?: string | null;
  logoUrl?: string | null;
  /** Position in the rotation. Every scene has the brand color as its background; the pattern changes. */
  sceneIndex: number;
  /** BUBBLES, RINGS or STRIPES; anything else reads as BUBBLES. */
  pattern: string;
  hook?: string | null;
  qrNote?: string | null;
  smallPrint?: string | null;
  /** CSS font-family stacks; absent uses the system font. */
  headingFontFamily?: string | null;
  bodyFontFamily?: string | null;
  /** Rendered width in CSS pixels; the screen scales to fit. */
  width?: number;
  className?: string;
}

const STAGE = {
  portrait: { width: 540, height: 960 },
  landscape: { width: 960, height: 540 },
} as const;

// The screen's text is computed black or white for contrast, and its QR panel is white, as on the device: these are
// the kiosk's own colors on the tenant's brand, not dashboard theme colors.
const BLACK = CHECK_IN_BLACK;
const WHITE = CHECK_IN_WHITE;

/** Background shapes, drawn in the stage's own units so circles stay round in either orientation. */
function Decorations({
  pattern,
  light,
  width,
  height,
}: {
  pattern: string;
  light: boolean;
  width: number;
  height: number;
}) {
  const stroke = light ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.28)";
  const fill = light ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.08)";
  const kind =
    pattern.toUpperCase() === "RINGS" || pattern.toUpperCase() === "STRIPES"
      ? pattern.toUpperCase()
      : "BUBBLES";
  const unit = Math.min(width, height) / 100;
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      data-pattern={kind}
    >
      {kind === "STRIPES"
        ? Array.from({ length: Math.ceil((width + height) / (26 * unit)) }, (_, i) => (
            <rect
              key={i}
              x={-height + i * 26 * unit}
              y={-height}
              width={8 * unit}
              height={height * 3}
              fill={fill}
              transform={`rotate(20 ${-height + i * 26 * unit} 0)`}
            />
          ))
        : kind === "RINGS"
          ? [24, 40, 56].map((r) => (
              <circle
                key={r}
                cx={width * 0.88}
                cy={height * 0.14}
                r={r * unit}
                fill="none"
                stroke={stroke}
                strokeWidth={unit}
              />
            ))
          : [
              [0.22, 0.1, 12],
              [0.12, 0.3, 18],
              [0.92, 0.14, 8],
              [0.62, 0.48, 9],
            ].map(([x, y, r]) => (
              <circle
                key={`${x}-${y}`}
                cx={x! * width}
                cy={y! * height}
                r={r! * unit}
                fill={fill}
                stroke={stroke}
                strokeWidth={0.7 * unit}
              />
            ))}
    </svg>
  );
}

/** The check-in screen as the kiosk draws it, scaled down to `width`. */
export function CheckInScreenPreview({
  orientation,
  language,
  programName,
  programMode,
  brandColor,
  accentColor,
  logoUrl,
  sceneIndex,
  pattern,
  hook,
  qrNote,
  smallPrint,
  headingFontFamily,
  bodyFontFamily,
  width = 270,
  className,
}: CheckInScreenPreviewProps): React.ReactNode {
  const stage = STAGE[orientation];
  const scale = width / stage.width;
  const background = checkInSceneBackground(sceneIndex, brandColor, accentColor);
  const text = checkInTextColor(background);
  const { headline, earn, everyVisit, scanLive, join } = checkInScreenCopy(programMode, language);
  const portrait = orientation === "portrait";
  const [logoFailed, setLogoFailed] = React.useState(false);
  React.useEffect(() => setLogoFailed(false), [logoUrl]);
  const heading = headingFontFamily ?? undefined;
  const body = bodyFontFamily ?? undefined;

  return (
    <div
      className={cn("border-border relative overflow-hidden rounded-md border", className)}
      style={{ width, height: stage.height * scale }}
      role="img"
      aria-label={`Preview of the ${orientation} check-in screen in ${language === "en" ? "English" : "Spanish"}`}
      data-testid="check-in-screen-preview"
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          width: stage.width,
          height: stage.height,
          transform: `scale(${scale})`,
          backgroundColor: background,
          color: text,
        }}
        data-background={background}
        data-text={text}
      >
        <Decorations
          pattern={pattern}
          light={text === BLACK}
          width={stage.width}
          height={stage.height}
        />
        <div
          className={cn(
            "relative flex h-full",
            portrait
              ? "flex-col gap-4 px-10 pt-14 pb-10"
              : "flex-row items-center gap-10 px-10 py-8"
          )}
        >
          <div className={cn("flex flex-col gap-3", portrait ? "" : "flex-1")} lang={language}>
            {logoUrl && !logoFailed && (
              <img
                src={logoUrl}
                alt=""
                className="h-14 w-auto self-start object-contain"
                onError={() => setLogoFailed(true)}
              />
            )}
            {hook && (
              <p
                className="text-[22px] leading-tight font-black uppercase"
                style={{ fontFamily: heading }}
              >
                {hook}
              </p>
            )}
            <p
              className={cn(
                "leading-none font-black uppercase",
                portrait ? "text-[60px]" : "text-[48px]"
              )}
              style={{ fontFamily: heading, overflowWrap: "anywhere" }}
            >
              {programName || "Your program"}
            </p>
            <p className="text-[38px] leading-none font-black" style={{ fontFamily: heading }}>
              {headline}
            </p>
            <p
              className="self-start px-4 py-2 text-[18px] font-black"
              style={{ fontFamily: heading, backgroundColor: text, color: background }}
            >
              {earn}
            </p>
            <p className="text-[20px] font-semibold" style={{ fontFamily: body }}>
              {everyVisit}
            </p>
          </div>
          <div
            className={cn(
              "flex flex-col items-center gap-3 px-8 py-6",
              portrait ? "flex-1 justify-center" : "w-[360px] self-stretch justify-center"
            )}
            lang={language}
            style={{ fontFamily: body, backgroundColor: WHITE, color: BLACK }}
          >
            <div
              className="flex aspect-square w-[220px] items-center justify-center border-2"
              style={{ borderColor: BLACK }}
            >
              <QrCode className="h-[170px] w-[170px]" strokeWidth={1.25} aria-hidden="true" />
            </div>
            <p className="text-center text-[12px]">{scanLive}</p>
            {qrNote && <p className="text-center text-[16px] font-semibold">{qrNote}</p>}
            <p className="w-full border-t pt-2" style={{ borderColor: BLACK }} />
            <p
              className="w-full px-4 py-2 text-[14px] font-bold"
              style={{ backgroundColor: BLACK, color: WHITE }}
            >
              ↑ {join}
            </p>
            {smallPrint && <p className="text-center text-[11px]">{smallPrint}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
