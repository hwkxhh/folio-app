"use client";

import { Minus, Plus } from "lucide-react";

export const ZOOM_LEVELS = [50, 75, 100, 125, 150, 200, 300];

export function Zoom({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const step = (by: number) => onChange(ZOOM_LEVELS[ZOOM_LEVELS.indexOf(value) + by]);
  return (
    <div className="zoom" role="group" aria-label="Zoom">
      <button
        className="tool"
        aria-label="Zoom out"
        title="Zoom out"
        disabled={value === ZOOM_LEVELS[0]}
        onClick={() => step(-1)}
      >
        <Minus size={16} />
      </button>
      <select aria-label="Zoom level" value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {ZOOM_LEVELS.map((level) => (
          <option key={level} value={level}>
            {level}%
          </option>
        ))}
      </select>
      <button
        className="tool"
        aria-label="Zoom in"
        title="Zoom in"
        disabled={value === ZOOM_LEVELS.at(-1)}
        onClick={() => step(1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
