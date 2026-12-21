import { clsx } from "clsx";
import { ChevronDown, LogOut, Menu, User as UserIcon, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Logo } from "./Logo";

export const NAV_LINKS = [
  { to: "/venues", label: "Book a venue" },
  { to: "/games", label: "Join a game" },
  { to: "/coaches", label: "Find a coach" },
  { to: "/list-your-venue", label: "List your venue" },
];

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;
  const links = [
    { to: "/bookings", label: "My bookings" },
    { to: "/account", label: "Account settings" },
    ...(user.role === "OWNER" || user.role === "ADMIN" ? [{ to: "/owner", label: "Venue dashboard" }] : []),
    ...(user.role === "ADMIN" ? [{ to: "/admin", label: "Admin panel" }] : []),
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pr-3 pl-1 text-sm font-medium hover:bg-slate-50"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-800">
            {user.name.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="max-w-28 truncate">{user.name.split(" ")[0]}</span>
        <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          <div className="border-b border-slate-100 px-4 py-2.5">
            <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          {links.map((l) => (
            <Link key={l.to} to={l.to} role="menuitem" onClick={() => setOpen(false)} className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
              {l.label}
            </Link>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              setOpen(false);
              await logout();
              navigate("/");
            }}
            className="flex w-full items-center gap-2 border-t border-slate-100 px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function Header() {
  const { user, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV_LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                clsx("rounded-lg px-3 py-2 text-sm font-medium transition", isActive ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:text-slate-900")
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          {loading ? (
            <div className="h-9 w-24 animate-pulse rounded-full bg-slate-100" />
          ) : user ? (
            <UserMenu />
          ) : (
            <>
              <Link to="/login" className="btn-ghost">
                Sign in
              </Link>
              <Link to="/register" className="btn-primary">
                Sign up free
              </Link>
            </>
          )}
        </div>
        <button
          type="button"
          className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
          onClick={() => setMobileOpen((o) => !o)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white lg:hidden">
          <nav className="container-page flex flex-col py-3" aria-label="Mobile">
            {NAV_LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} className="rounded-lg px-3 py-2.5 font-medium text-slate-700 hover:bg-slate-50">
                {l.label}
              </NavLink>
            ))}
            <div className="mt-2 border-t border-slate-100 pt-3">
              {user ? (
                <MobileUserLinks />
              ) : (
                <div className="flex gap-2">
                  <Link to="/login" className="btn-secondary flex-1">
                    Sign in
                  </Link>
                  <Link to="/register" className="btn-primary flex-1">
                    Sign up free
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

function MobileUserLinks() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <div className="flex flex-col">
      <p className="flex items-center gap-2 px-3 py-2 text-sm text-slate-500">
        <UserIcon className="h-4 w-4" /> {user.email}
      </p>
      <Link to="/bookings" className="rounded-lg px-3 py-2.5 font-medium text-slate-700 hover:bg-slate-50">
        My bookings
      </Link>
      <Link to="/account" className="rounded-lg px-3 py-2.5 font-medium text-slate-700 hover:bg-slate-50">
        Account settings
      </Link>
      {(user.role === "OWNER" || user.role === "ADMIN") && (
        <Link to="/owner" className="rounded-lg px-3 py-2.5 font-medium text-slate-700 hover:bg-slate-50">
          Venue dashboard
        </Link>
      )}
      {user.role === "ADMIN" && (
        <Link to="/admin" className="rounded-lg px-3 py-2.5 font-medium text-slate-700 hover:bg-slate-50">
          Admin panel
        </Link>
      )}
      <button
        type="button"
        onClick={async () => {
          await logout();
          navigate("/");
        }}
        className="rounded-lg px-3 py-2.5 text-left font-medium text-red-600 hover:bg-red-50"
      >
        Sign out
      </button>
    </div>
  );
}
