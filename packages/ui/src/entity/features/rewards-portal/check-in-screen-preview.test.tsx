import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CheckInScreenPreview } from "./check-in-screen-preview";
import { checkInSceneBackground, checkInTextColor } from "./check-in-screen-rules";

const base = {
  orientation: "portrait" as const,
  language: "en" as const,
  programName: "Fresh Five Rewards",
  programMode: "PUNCH",
  brandColor: "#58DEE4",
  accentColor: null,
  sceneIndex: 0,
  pattern: "BUBBLES",
};

describe("CheckInScreenPreview", () => {
  it("uses the brand color on every scene, as the kiosk does (Nate, 2026-11-30)", () => {
    for (const index of [0, 1, 2, 3]) {
      expect(checkInSceneBackground(index, "#58DEE4", null)).toBe("#58DEE4");
    }
    expect(checkInSceneBackground(1, null, null)).toBe("#155E75");
    expect(checkInSceneBackground(1, "58DEE4", null)).toBe("#155E75");
  });

  it("ignores the accent color (Nate, 2026-11-30)", () => {
    expect(checkInSceneBackground(1, "#58DEE4", "#111111")).toBe(
      checkInSceneBackground(1, "#58DEE4", null)
    );
  });

  it("picks black or white text by contrast, as the kiosk does", () => {
    expect(checkInTextColor("#58DEE4")).toBe("#000000");
    expect(checkInTextColor("#155E75")).toBe("#FFFFFF");
  });

  it("shows the scene's hook, wording for the mode and language, and the notes", () => {
    render(
      <CheckInScreenPreview
        {...base}
        language="es"
        programMode="POINTS"
        hook="Lave. Gane."
        qrNote="¿Pagó en la máquina? Escanee aquí."
        smallPrint="Los premios vencen en 12 meses."
      />
    );
    expect(screen.getByText("Lave. Gane.")).toBeInTheDocument();
    expect(screen.getByText("ESCANEE Y GANE SUS PUNTOS")).toBeInTheDocument();
    expect(screen.getByText("¿Pagó en la máquina? Escanee aquí.")).toBeInTheDocument();
    expect(screen.getByText("Los premios vencen en 12 meses.")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /portrait check-in screen in Spanish/ })
    ).toBeInTheDocument();
  });

  it("scales the stage to the width, keeping the screen's shape", () => {
    const { rerender } = render(<CheckInScreenPreview {...base} width={270} />);
    expect(screen.getByTestId("check-in-screen-preview")).toHaveStyle({
      width: "270px",
      height: "480px",
    });
    rerender(<CheckInScreenPreview {...base} orientation="landscape" width={480} />);
    expect(screen.getByTestId("check-in-screen-preview")).toHaveStyle({
      width: "480px",
      height: "270px",
    });
  });

  it("treats tenant text as text, never markup", () => {
    render(<CheckInScreenPreview {...base} programName={'<img src=x onerror="alert(1)">'} />);
    expect(screen.getByText('<img src=x onerror="alert(1)">')).toBeInTheDocument();
    expect(document.querySelector("img[src='x']")).toBeNull();
  });
});
