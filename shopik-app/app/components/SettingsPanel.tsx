"use client";
import type { WorkspaceBoot } from "@/lib/workspace-boot";
import type { MutationData } from "@/lib/list-model";
import WorkspaceMembers from "./WorkspaceMembers";
import WorkspaceSwitcher from "./WorkspaceSwitcher";
import Avatar from "./Avatar";
import SignOutButton from "./SignOutButton";
import RetryLoad from "./RetryLoad";
import CategoryManager from "./CategoryManager";
import TagManager from "../tags/TagManager";
import ThemePicker from "../settings/ThemePicker";
import { useEffect } from "react";
import { IconHome, IconPackage, IconPalette, IconTag, IconUsers } from "@tabler/icons-react";
import { themeLabels } from "@/lib/theme";
import { useTheme } from "./ThemeProvider";
import SettingsDisclosure, { openSettingsAnchor } from "./SettingsDisclosure";

// Shared bootstrap makes settings available without a page roundtrip.
export default function SettingsPanel({
  boot,
  onChange,
  onWorkspaceRenamed,
  active = true,
}: {
  active?: boolean;
  boot: WorkspaceBoot;
  onChange: (change: MutationData) => void;
  onWorkspaceRenamed?: (id: string, name: string) => void;
}) {
  const { workspace, account, email, theme } = boot;
  const tags = { data: boot.tags, error: boot.tagsError };
  const categories = { data: boot.categories, error: boot.categoriesError };
  const { selected } = useTheme();
  useEffect(() => {
    if (!active) return;
    const open = () => { if (window.location.hash) openSettingsAnchor(window.location.hash); };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [active]);
  return (
    <div className="flex flex-1 flex-col bg-page text-foreground">
      <main className="app-main settings-grid">
        <h1 className="font-semibold">Налаштування акаунта</h1>

        <SettingsDisclosure id="appearance" title="Колірна тема" summary={themeLabels[selected]} icon={IconPalette}>
          {theme.error ? (
            <div role="alert">
              <p>Не вдалося завантажити особисту тему.</p>
              <RetryLoad />
            </div>
          ) : (
            <ThemePicker />
          )}
        </SettingsDisclosure>

        {/* These sections manage shared data in the current Workspace. */}
        <SettingsDisclosure id="tags" title="Теги" summary={`${workspace.workspace_name} · тегів: ${tags.data.length}`} icon={IconTag}>
          {tags.error ? (
            <div role="alert">
              <p>Не вдалося завантажити теги.</p>
              <RetryLoad />
            </div>
          ) : (
            <TagManager
              onChange={onChange}
              workspaceId={workspace.workspace_id}
              tags={tags.data ?? []}
            />
          )}
        </SettingsDisclosure>
        <SettingsDisclosure id="categories" title="Категорії" summary={`${workspace.workspace_name} · категорій: ${categories.data.length}`} icon={IconPackage}>
          {categories.error ? (
            <div role="alert">
              <p>Не вдалося завантажити категорії.</p>
              <RetryLoad />
            </div>
          ) : (
            <CategoryManager
              userId={boot.userId}
              onChange={onChange}
              workspaceId={workspace.workspace_id}
              categories={categories.data ?? []}
            />
          )}
        </SettingsDisclosure>
        <SettingsDisclosure id="workspaces" title="Робочі простори" summary={`Поточний · ${workspace.workspace_name}`} icon={IconHome}>
          <WorkspaceSwitcher
            key={workspace.workspace_id}
            workspaceId={workspace.workspace_id}
            active={active}
            onRenamed={onWorkspaceRenamed}
          />
        </SettingsDisclosure>
        {/* Existing Workspace members and owner-only removal are distinct from account logout. */}
        <SettingsDisclosure id="members" title="Учасники простору" summary={workspace.workspace_name} icon={IconUsers}>
          <WorkspaceMembers
            active={active}
            workspaceId={workspace.workspace_id}
            userId={boot.userId}
            onRemoved={() => onChange({ workspaceChanged: true })}
          />
        </SettingsDisclosure>
        {/* Personal account and logout, separate from shared Workspace management. */}
        <section
          id="account"
          aria-labelledby="account-title"
          className="space-y-4 rounded-lg bg-surface p-5 shadow-sm"
        >
          <h2 id="account-title" className="text-lg font-semibold">
            Акаунт
          </h2>
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={account.name} url={account.avatar_url} />
            <div className="min-w-0">
              <p className="break-words font-medium">{account.name}</p>
              <p className="break-all text-sm text-muted">{email}</p>
            </div>
          </div>
          <SignOutButton />
        </section>
      </main>
    </div>
  );
}
