'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LoginForm } from './auth/login-form';
import { useSession } from './auth/session-provider';

const navigation = [
  { href: '/', label: '首頁', icon: 'home' },
  { href: '/problems', label: '題目', icon: 'book' },
  { href: '/contests', label: '競賽', icon: 'book' },
  { href: '/submissions', label: '提交紀錄', icon: 'code' },
] as const;

const routeLabels: Array<[string, string]> = [
  ['/admin/contests', '競賽管理'],
  ['/admin/users', '帳號管理'],
  ['/admin/problems', '題目管理'],
  ['/admin/languages', '語言設定'],
  ['/admin', '管理後台'],
  ['/problems/', '題目詳情'],
  ['/problems', '題目集'],
  ['/submissions/', '提交詳情'],
  ['/submissions', '提交紀錄'],
  ['/contests/', '競賽詳情'],
  ['/contests', '競賽'],
  ['/login', '登入'],
  ['/', '首頁'],
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useSession();
  const currentLabel =
    routeLabels.find(([path]) =>
      path === '/' ? pathname === '/' : pathname.startsWith(path),
    )?.[1] ?? 'Mars Online Judge';

  return (
    <div className="mars-shell">
      <aside className="mars-sidebar" aria-label="主要導覽">
        <Link
          className="mars-brand"
          href="/"
          aria-label="Mars Online Judge 首頁"
        >
          M<span>.</span>
        </Link>
        <nav className="mars-nav">
          {user &&
            navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                aria-current={
                  pathname === item.href ||
                  (item.href !== '/' && pathname.startsWith(`${item.href}/`))
                    ? 'page'
                    : undefined
                }
                title={item.label}
                className="mars-nav-link"
              >
                <NavIcon name={item.icon} />
                <span className="mars-nav-label">{item.label}</span>
              </Link>
            ))}
          {user?.role === 'admin' && (
            <Link
              href="/admin"
              aria-label="管理後台"
              aria-current={pathname.startsWith('/admin') ? 'page' : undefined}
              title="管理後台"
              className="mars-nav-link"
            >
              <NavIcon name="settings" />
              <span className="mars-nav-label">管理後台</span>
            </Link>
          )}
        </nav>
        <div className="mars-sidebar-bottom">
          <Link
            href="/login"
            aria-label="登入"
            title="登入"
            className="mars-nav-link"
          >
            <NavIcon name="user" />
            <span className="mars-nav-label">登入</span>
          </Link>
        </div>
      </aside>
      <div className="mars-main-column">
        <header className="mars-topbar">
          <div className="mars-breadcrumb" aria-label="麵包屑導覽">
            <Link href="/">Mars Online Judge</Link>
            <span aria-hidden="true">›</span>
            <span>{currentLabel}</span>
          </div>
          <div className="mars-account">
            {user && (
              <>
                <span className="mars-account-name">{user.displayName}</span>
                <button
                  className="mars-account-action"
                  onClick={() =>
                    void logout().then(() => router.replace('/login'))
                  }
                >
                  登出
                </button>
              </>
            )}
          </div>
        </header>
        <div className="mars-page-content">
          {user || pathname === '/login' ? (
            children
          ) : loading ? (
            <p role="status" className="px-4 py-12 text-center text-sm">
              正在確認登入狀態…
            </p>
          ) : (
            <LoginForm />
          )}
        </div>
      </div>
    </div>
  );
}

function NavIcon({
  name,
}: {
  name: 'home' | 'book' | 'code' | 'settings' | 'user';
}) {
  const paths = {
    home: (
      <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v11h14V9M9 20v-6h6v6" />
      </>
    ),
    book: (
      <>
        <path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v20H7.5A2.5 2.5 0 0 1 5 19.5z" />
        <path d="M5 18a2 2 0 0 1 2-2h13M9 6h6" />
      </>
    ),
    code: (
      <>
        <path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-11-2 14" />
      </>
    ),
    settings: (
      <>
        <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
        <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9L16 20.7h-2.8l-.3-1.8a8 8 0 0 1-1.7 0l-1.1 1.4-2.4-1.4.6-1.7a8 8 0 0 1-.9-1.5L5.7 15v-2.8l1.8-.3a8 8 0 0 1 0-1.7L6.1 9.1l1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9L11 4.7h2.8l.3 1.8a8 8 0 0 1 1.7 0l1.1-1.4 2.4 1.4-.6 1.7a8 8 0 0 1 .9 1.5l1.8.3v2.8l-1.8.3a8 8 0 0 1-.2 1.9Z" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
