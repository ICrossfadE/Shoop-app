import { tagTextColor, type Tag } from "@/lib/tags";
import { IconCheck, IconTag } from "@tabler/icons-react";
import type { CSSProperties, ReactNode } from "react";

// One presentation keeps colors consistent across tags, products and expenses.
export default function TagBadge({
  tag,
  selected = false,
  settings = false,
  children,
}: {
  tag: Pick<Tag, "name" | "color">;
  selected?: boolean;
  settings?: boolean;
  children?: ReactNode;
}) {
  const style = settings
    ? { "--tag-color": tag.color } as CSSProperties
    : { backgroundColor: tag.color, color: tagTextColor(tag.color) };
  return (
    <span
      className={settings ? "tag-badge tag-badge--settings" : "tag-badge"}
      style={style}
    >
      {/* Keep selection and tag glyphs decorative; the parent button supplies its name. */}
      {selected && <IconCheck size={14} aria-hidden="true" />}
      <IconTag size={14} aria-hidden="true" />
      <span>{tag.name}</span>
      {children}
    </span>
  );
}
