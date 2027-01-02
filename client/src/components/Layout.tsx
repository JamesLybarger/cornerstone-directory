import { ReactNode, useState } from "react";
import { Link, useLocation } from "wouter";
import { referralPath, useReferralLinkParams } from "../lib/referral-link";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Menu, X, BookOpen, ShoppingBag, Users, Store,
  Library, LayoutDashboard, LogIn, LogOut, UserPlus, ChevronDown, UserCog, ShieldAlert, Church
} from "lucide-react";
import logoMark from "@/assets/cornerstone-mark.webp";
import logoFull from "@/assets/cornerstone-logo.webp";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const navLinks = [
  { href: "/blog", label: "Blog", icon: BookOpen },
  { href: "/store", label: "Store", icon: ShoppingBag },
  { href: "/marketplace", label: "Marketplace", icon: Store },
  { href: "/directory", label: "Directory", icon: Users },
  { href: "/churches", label: "Churches", icon: Church },
  { href: "/resources", label: "Resources", icon: Library },
];

export default function Layout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const [location] = useLocation();
  const { referralCode } = useReferralLinkParams();
  const membershipHref = referralPath("/membership", referralCode);

  const isActive = (href: string) => location === href;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* TOP BAR */}
      {location !== "/" && !location.startsWith("/church") && location !== "/arizona-church-initiative" && location !== "/admin/churches" && <div className="w-full brand-gradient text-primary-foreground text-xs font-semibold text-center py-1.5 tracking-wide">
        <Link href={membershipHref} className="underline font-bold">Learn about Founding Membership and listing options</Link>
      </div>}

      {/* NAVBAR */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between h-16">
          {/* LOGO */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <img src={logoMark} alt="" width={256} height={163} className="h-8 w-auto" />
            <div>
              <span className="font-display font-bold text-base uppercase tracking-wide text-[hsl(var(--cream))] block leading-none">Cornerstone</span>
              <span className="font-display font-bold text-[10px] uppercase tracking-[0.32em] gold-text block leading-none mt-1">Directory</span>
            </div>
          </Link>

          {/* DESKTOP NAV */}
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map(({ href, label }) => (
              <Link key={href} href={href}>
                <span className={`px-3 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  isActive(href)
                    ? "text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                }`}>
                  {label}
                </span>
              </Link>
            ))}
          </nav>

          {/* RIGHT SIDE */}
          <div className="hidden md:flex items-center gap-2">
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="gap-2 text-sm" data-testid="user-menu">
                    <div className="w-7 h-7 brand-gradient rounded-full flex items-center justify-center text-xs font-bold text-primary-foreground">
                      {user.firstName[0]}{user.lastName[0]}
                    </div>
                    <span>{user.firstName}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard" className="flex items-center gap-2 cursor-pointer">
                      <LayoutDashboard className="w-4 h-4" /> My Dashboard
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/church-dashboard" className="flex items-center gap-2 cursor-pointer"><Church className="w-4 h-4" /> My Churches</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/profile" className="flex items-center gap-2 cursor-pointer">
                      <UserCog className="w-4 h-4" /> Edit Profile
                    </Link>
                  </DropdownMenuItem>
                  {user.membershipTier === "free" && (
                    <DropdownMenuItem asChild>
                      <button
                        className="flex items-center gap-2 cursor-pointer w-full text-primary font-semibold"
                        onClick={() => {
                          window.location.hash = membershipHref;
                        }}
                      >
                        <UserPlus className="w-4 h-4" /> Upgrade Membership
                      </button>
                    </DropdownMenuItem>
                  )}
                  {user.role === "admin" && (
                    <DropdownMenuItem asChild>
                      <Link href="/admin" className="flex items-center gap-2 cursor-pointer">
                        <ShieldAlert className="w-4 h-4" /> Admin Panel
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={logout} className="text-destructive gap-2 cursor-pointer">
                    <LogOut className="w-4 h-4" /> Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost" size="sm" className="gap-1.5" data-testid="btn-login">
                    <LogIn className="w-4 h-4" /> Sign In
                  </Button>
                </Link>
                <Link href={membershipHref}>
                  <Button size="sm" className="brand-gradient text-primary-foreground font-bold shine-btn" data-testid="btn-register">
                    <UserPlus className="w-4 h-4 mr-1.5" /> Join Now
                  </Button>
                </Link>
              </>
            )}
          </div>

          {/* MOBILE HAMBURGER */}
          <button
            className="md:hidden p-2 text-foreground"
            onClick={() => setMobileOpen(!mobileOpen)}
            data-testid="btn-mobile-menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* MOBILE MENU */}
        {mobileOpen && (
          <div className="md:hidden border-t border-border bg-background px-4 py-4 flex flex-col gap-2">
            {navLinks.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setMobileOpen(false)}>
                <span className="flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg hover:bg-muted cursor-pointer">
                  <Icon className="w-4 h-4 text-primary" />
                  {label}
                </span>
              </Link>
            ))}
            <div className="border-t border-border mt-2 pt-3 flex flex-col gap-2">
              {user ? (
                <>
                  <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
                    <span className="flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg hover:bg-muted cursor-pointer">
                      <LayoutDashboard className="w-4 h-4 text-primary" /> Dashboard
                    </span>
                  </Link>
                  {user.membershipTier === "free" && <Link href={membershipHref} onClick={() => setMobileOpen(false)}><span className="flex items-center gap-2.5 px-3 py-2.5 text-sm font-semibold rounded-lg hover:bg-muted cursor-pointer text-primary"><UserPlus className="w-4 h-4" /> Upgrade Membership</span></Link>}
                  <Link href="/church-dashboard" onClick={() => setMobileOpen(false)}><span className="flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg hover:bg-muted cursor-pointer"><Church className="w-4 h-4 text-primary" /> My Churches</span></Link>
                  <Link href="/profile" onClick={() => setMobileOpen(false)}>
                    <span className="flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg hover:bg-muted cursor-pointer">
                      <UserCog className="w-4 h-4 text-primary" /> Edit Profile
                    </span>
                  </Link>
                  {user.role === "admin" && (
                    <Link href="/admin" onClick={() => setMobileOpen(false)}>
                      <span className="flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg hover:bg-muted cursor-pointer">
                        <ShieldAlert className="w-4 h-4 text-primary" /> Admin Panel
                      </span>
                    </Link>
                  )}
                  <button onClick={() => { logout(); setMobileOpen(false); }} className="flex items-center gap-2.5 px-3 py-2.5 text-sm text-destructive rounded-lg hover:bg-muted w-full text-left">
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link href="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="ghost" size="sm" className="w-full justify-start gap-2">
                      <LogIn className="w-4 h-4" /> Sign In
                    </Button>
                  </Link>
                  <Link href={membershipHref} onClick={() => setMobileOpen(false)}>
                    <Button size="sm" className="w-full brand-gradient text-primary-foreground font-bold">
                      <UserPlus className="w-4 h-4 mr-1.5" /> Join Now
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* PAGE CONTENT */}
      <main className="flex-1">
        {children}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-border bg-card mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="col-span-1 md:col-span-2">
            <img src={logoFull} alt="Cornerstone Directory" width={480} height={480} className="w-36 h-36 mb-4" />
            <p className="text-muted-foreground text-sm leading-relaxed max-w-sm">
              The Christian business directory built so believers can find and support each other. Rooted in faith. Built for community.
            </p>
            <p className="verse-block mt-4 text-xs max-w-xs">
              "The stone the builders rejected has become the cornerstone." — Psalm 118:22
            </p>
          </div>
          <div>
            <h4 className="font-heading font-700 text-sm mb-3">Platform</h4>
            <ul className="space-y-2">
              {[["Blog", "/blog"], ["Store", "/store"], ["Directory", "/directory"], ["Resources", "/resources"]].map(([label, href]) => (
                <li key={href}>
                  <Link href={href}>
                    <span className="text-muted-foreground text-sm hover:text-foreground transition-colors cursor-pointer">{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="font-heading font-700 text-sm mb-3">Membership</h4>
            <ul className="space-y-2">
              {[["Membership & Pricing", membershipHref], ["Sign In", "/login"], ["Dashboard", "/dashboard"]].map(([label, href]) => (
                <li key={href}>
                  <Link href={href}>
                    <span className="text-muted-foreground text-sm hover:text-foreground transition-colors cursor-pointer">{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="border-t border-border py-4">
          <p className="text-center text-xs text-muted-foreground">
            © {new Date().getFullYear()} Cornerstone Directory. Built for the Body of Christ.
          </p>
        </div>
      </footer>
    </div>
  );
}
