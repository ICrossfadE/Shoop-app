import { IconChevronDown } from "@tabler/icons-react";
import type { TablerIcon } from "@tabler/icons-react";
import type { ReactNode } from "react";

// Native disclosures keep every settings form mounted and keyboard accessible.
export default function SettingsDisclosure({ id, title, summary, icon: Icon, children }: {
  id: string;
  title: string;
  summary: string;
  icon: TablerIcon;
  children: ReactNode;
}) {
  return (
    <section className="settings-card" id={id} aria-labelledby={`${id}-title`}>
      <details>
        <summary className="settings-card-summary">
          <span className="settings-card-icon"><Icon size={21} aria-hidden="true" /></span>
          <span className="settings-card-label">
            <strong id={`${id}-title`}>{title}</strong>
            <small>{summary}</small>
          </span>
          <IconChevronDown size={17} className="accordion-chevron" aria-hidden="true" />
        </summary>
        <div className="settings-card-content">{children}</div>
      </details>
    </section>
  );
}

// Hash links such as /settings#tags open the matching section before scrolling.
export function openSettingsAnchor(hash: string) {
  const section = document.getElementById(hash.slice(1));
  if (!section) return;
  const disclosure = section.querySelector("details");
  if (disclosure && section.classList.contains("settings-card")) disclosure.open = true;
  section.scrollIntoView();
}
