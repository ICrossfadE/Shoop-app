import Link from "./ScreenLink";
import type { Account } from "@/lib/identity";
import Avatar from "./Avatar";
import { IconHome, IconShoppingBag, IconWallet } from "@tabler/icons-react";
import type { Screen } from "@/lib/workspace-boot";


// One header gives every protected page the same visible Google account.
export default function AppHeader({
  account,
  page,
  workspace,
}: {
  account: Account;
  page: Screen;
  workspace?: { workspace_id: string; workspace_name: string; member_role: 'owner' | 'member' };
}) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <Link href="/" className="brand">
          <span className="brand-mark"><IconShoppingBag size={23} aria-hidden="true" /></span>Shopik
        </Link>
        <nav aria-label="Основна навігація" className="flex flex-wrap gap-4">
          <Link
            href="/"
            aria-current={page === "products" ? "page" : undefined}
          >
            <IconShoppingBag size={17} aria-hidden="true" />Список покупок
          </Link>
          <Link
            href="/expenses"
            aria-current={page === "expenses" || page === "plan-actual" ? "page" : undefined}
          >
            <IconWallet size={17} aria-hidden="true" />Витрати
          </Link>
        </nav>
        <div className="flex items-center gap-3">
          {/* <ThemeToggle /> */}
          <Link
            href="/settings"
            aria-label={`Налаштування акаунта: ${account.name}`}
            aria-current={page === "settings" ? "page" : undefined}
            className="profile-link flex min-h-11 min-w-11 max-w-full items-center gap-3 rounded"
          >
            <Avatar name={account.name} url={account.avatar_url} />
            <span
              className="account-name max-w-40 truncate"
              title={account.name}
            >
              {account.name}
            </span>
          </Link>
        </div>
      </div>
      {/* Workspace context stays visible on every protected screen. */}
      {workspace && <p className="workspace-context"><IconHome size={16} aria-hidden="true" /><strong>{workspace.workspace_name}</strong><span>· {workspace.member_role === 'owner' ? 'Мій простір' : 'Запрошений простір'}</span></p>}
    </header>
  );
}
