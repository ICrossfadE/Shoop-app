"use client";
import { useId } from "react";

// Tags and categories share the native picker and its visible hex value.
export default function ColorControl({
  color,
  onChange,
}: {
  color: string;
  onChange: (color: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block font-medium">Колір</label>
      <div className="tag-color-control">
        <input
          id={id}
          name="color"
          type="color"
          required
          value={color}
          onInput={(event) => onChange(event.currentTarget.value.toUpperCase())}
          className="cursor-pointer"
          aria-describedby={`${id}-hex`}
        />
        <span id={`${id}-hex`}>{color}</span>
      </div>
    </div>
  );
}
