import { ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  PenSquare,
  BarChart3,
  QrCode,
  Link2,
  LogOut,
  Menu,
  X,
  Cog,
  Eye,
  Globe,
  ArrowLeft,
  UserCircle,
  CheckCircle2,
  Crown,
  Zap,
  ArrowRight,
  ChevronDown,
  Sparkles,
  type LucideIcon
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { AppHead } from '@/components/AppHead';
import { useEntitlements } from '@/hooks/useEntitlements';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { supabase } from '@/integrations/supabase/client';

interface DashboardLayoutProps {
  children: ReactNode;
  onAddContent?: () => void;
  /** TL.SOC.4: the editor owns the View Live gesture so it can warn about
   *  URL-less social rows first. Absent (any non-editor page) = plain open. */
  onViewLive?: () => void;
  /** TL.HANDLE.2: the editor's live page handle. The layout's own read below
   *  runs once per mount, so after a rename in the hub it would still name the
   *  old URL; when the editor passes its refetched handle, that one wins. */
  handle?: string;
}

interface ProfileCompletion {
  percentage: number;
  items: { labelKey: string; completed: boolean }[];
}

type UserPlan = 'Free' | 'Pro' | 'Business';

const planBadgeStyles: Record<UserPlan, string> = {
  Free: 'bg-muted text-muted-foreground border-border cursor-pointer hover:bg-muted/80',
  Pro: 'bg-[#C9A55C] text-[#0e0c09] border-[#C9A55C]',
  Business: 'bg-[#C9A55C] text-[#0e0c09] border-[#C9A55C]',
};

interface NavItem {
  path: string;
  labelKey: string;
  icon: LucideIcon;
  /** UPGRADE.1 — renders in brand gold instead of the muted nav treatment. */
  gold?: boolean;
}

// Nav item definitions with translation keys
const baseNavItems: NavItem[] = [
  { path: '/dashboard', labelKey: 'dashLayout.dashboard', icon: LayoutDashboard },
  { path: '/dashboard/editor', labelKey: 'dashLayout.editor', icon: PenSquare },
  { path: '/dashboard/analytics', labelKey: 'dashLayout.analytics', icon: BarChart3 },
  { path: '/dashboard/qr', labelKey: 'dashLayout.qrCode', icon: QrCode },
  { path: '/dashboard/short-links', labelKey: 'dashLayout.shortLinks', icon: Link2 },
  { path: '/dashboard/settings', labelKey: 'dashLayout.settings', icon: Cog },
];

// UPGRADE.1 — appended for FREE plans only. Pro/Business never see it: there is
// nothing left to sell them, and Settings already owns "Manage billing".
const upgradeNavItem: NavItem = {
  path: '/dashboard/upgrade',
  labelKey: 'dashLayout.upgrade',
  icon: Sparkles,
  gold: true,
};

/** Nav row classes. Gold rows keep the same geometry — only the colour changes,
 *  so the Upgrade entry reads as an accent, not a different kind of control. */
const navItemClasses = (item: NavItem, isActive: boolean): string => {
  const base = 'flex items-center gap-3 px-4 py-3 rounded-lg transition-all';
  if (item.gold) {
    return `${base} ${
      isActive
        ? 'bg-[#C9A55C] text-[#0e0c09]'
        : 'text-[#C9A55C] hover:bg-[#C9A55C]/10'
    }`;
  }
  return `${base} ${
    isActive
      ? 'bg-primary text-primary-foreground'
      : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
  }`;
};

// The condensed mobile bottom bar shows only primary destinations; secondary
// tools (QR code, short links) live in the sidebar + slide-out menu so the
// 5-slot thumb bar (plus the Live button) never overflows.
const BOTTOM_NAV_PATHS = new Set([
  '/dashboard',
  '/dashboard/editor',
  '/dashboard/analytics',
  '/dashboard/setup',
  '/dashboard/settings',
]);

export function DashboardLayout({ children, onAddContent, onViewLive, handle }: DashboardLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut, user } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { entitlements } = useEntitlements();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isEditorPage = location.pathname === '/dashboard/editor';
  const [hasPage, setHasPage] = useState<boolean | null>(null);
  const [fetchedHandle, setPageHandle] = useState<string | null>(null);
  const pageHandle = handle ?? fetchedHandle;
  const [profileCompletion, setProfileCompletion] = useState<ProfileCompletion | null>(null);
  const userPlan = entitlements.label as UserPlan;
  const [showScrollIndicator, setShowScrollIndicator] = useState(true);
  const [showLivePreview, setShowLivePreview] = useState(false);

  // Plan badge reflects the real entitlement (profiles.plan via useEntitlements).

  const planFeatures = {
    Pro: [
      t('dashLayout.unlimitedLinks'),
      t('dashLayout.customThemes'),
      t('dashLayout.advancedAnalytics'),
      t('dashLayout.prioritySupport'),
    ],
    Business: [
      t('dashLayout.everythingInPro'),
      t('dashLayout.removeBranding'),
      t('dashLayout.apiAccess'),
    ],
  };

  // Scroll to top on route change and check scroll position for indicator
  useEffect(() => {
    window.scrollTo(0, 0);
    setShowScrollIndicator(true);
  }, [location.pathname]);

  // Handle scroll to show/hide bottom indicator
  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const windowHeight = window.innerHeight;
      const documentHeight = document.documentElement.scrollHeight;

      // Hide indicator when near bottom (within 100px)
      const isNearBottom = scrollTop + windowHeight >= documentHeight - 100;
      setShowScrollIndicator(!isNearBottom && documentHeight > windowHeight + 50);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll(); // Check initial state

    return () => window.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  // Check if user has set up their profile/page and calculate completion
  useEffect(() => {
    async function checkUserPage() {
      if (!user) {
        setHasPage(null);
        setProfileCompletion(null);
        return;
      }

      // Fetch page with related data for completion calculation
      const { data: page } = await supabase
        .from('pages')
        .select(`
          id,
          display_name,
          bio,
          avatar_url,
          handle
        `)
        .eq('user_id', user.id)
        .maybeSingle();

      setHasPage(!!page);
      setPageHandle(page?.handle || null);

      if (page) {
        // Fetch blocks count for this page
        const { data: modes } = await supabase
          .from('modes')
          .select('id')
          .eq('page_id', page.id);

        const modeIds = modes?.map(m => m.id) || [];

        let hasBlocks = false;
        if (modeIds.length > 0) {
          const { count } = await supabase
            .from('blocks')
            .select('id', { count: 'exact', head: true })
            .in('mode_id', modeIds);
          hasBlocks = (count || 0) > 0;
        }

        // Calculate completion
        const items = [
          { labelKey: 'dashLayout.displayName', completed: !!page.display_name },
          { labelKey: 'dashLayout.bio', completed: !!page.bio },
          { labelKey: 'dashLayout.profilePhoto', completed: !!page.avatar_url },
          { labelKey: 'dashLayout.customHandle', completed: !!page.handle && page.handle.length > 3 },
          { labelKey: 'dashLayout.addContentBlocks', completed: hasBlocks },
        ];

        const completedCount = items.filter(i => i.completed).length;
        const percentage = Math.round((completedCount / items.length) * 100);

        setProfileCompletion({ percentage, items });
      }
    }
    checkUserPage();
  }, [user?.id]);

  // Build nav items - only include Setup if user hasn't set up their profile
  const withSetup: NavItem[] = hasPage === false
    ? [
        ...baseNavItems.slice(0, 3), // Dashboard, Editor, Analytics
        { path: '/dashboard/setup', labelKey: 'dashLayout.profileSetup', icon: UserCircle },
        ...baseNavItems.slice(3), // AI Setup, Settings
      ]
    : baseNavItems;

  // UPGRADE.1 — Upgrade sits last, after Settings, on free plans only.
  const navItems: NavItem[] =
    userPlan === 'Free' ? [...withSetup, upgradeNavItem] : withSetup;

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  // Profile completion indicator component
  const ProfileCompletionIndicator = () => {
    if (!profileCompletion || profileCompletion.percentage === 100) return null;

    return (
      <div className="mx-4 mb-4 p-3 rounded-lg bg-secondary/50 border border-border">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-foreground">{t('dashLayout.profileCompletion')}</span>
          <span className="text-xs font-bold text-primary">{profileCompletion.percentage}%</span>
        </div>
        <Progress value={profileCompletion.percentage} className="h-2 mb-3" />
        <div className="space-y-1.5">
          {profileCompletion.items.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2 text-[11px]">
              <CheckCircle2
                className={`h-3 w-3 ${item.completed ? 'text-green-500' : 'text-muted-foreground/40'}`}
              />
              <span className={item.completed ? 'text-muted-foreground line-through' : 'text-foreground'}>
                {t(item.labelKey)}
              </span>
            </div>
          ))}
        </div>
        <Link
          to="/dashboard/editor"
          className="mt-3 block text-center text-xs text-primary hover:underline"
        >
          {t('dashLayout.completeProfile')}
        </Link>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHead />
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-50 lg:block lg:w-64 lg:overflow-y-auto lg:bg-card lg:border-r lg:border-border">
        <div className="flex h-16 items-center justify-between px-6 border-b border-border">
          <span className="text-2xl font-bold">
            <span className="text-foreground">Titi</span>
            <span className="italic text-primary">Links</span>
          </span>
          {userPlan === 'Free' ? (
            <Popover>
              <PopoverTrigger asChild>
                <Badge
                  variant="outline"
                  className={`text-[10px] px-1.5 py-0.5 font-semibold ${planBadgeStyles[userPlan]}`}
                >
                  {t('dashLayout.planFree')}
                </Badge>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-4" align="start">
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-primary" />
                    <span className="font-semibold text-sm">{t('dashLayout.upgradePlan')}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t('dashLayout.unlockFeatures')}
                  </p>
                  <div className="space-y-1.5">
                    {planFeatures.Pro.slice(0, 3).map((feature, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-xs">
                        <CheckCircle2 className="h-3 w-3 text-green-500" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                  <Link to="/dashboard/upgrade" data-testid="plan-badge-view-plans">
                    <Button size="sm" className="w-full mt-2 gap-1">
                      {t('dashLayout.viewPlans')} <ArrowRight className="h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              </PopoverContent>
            </Popover>
          ) : (
            <Badge
              variant="outline"
              className={`text-[10px] px-1.5 py-0.5 font-semibold ${planBadgeStyles[userPlan]}`}
            >
              <Crown className="h-2.5 w-2.5 mr-0.5" />
              {userPlan}
            </Badge>
          )}
        </div>
        <nav className="flex flex-col gap-1 p-4">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                data-testid={item.gold ? 'nav-upgrade' : undefined}
                className={navItemClasses(item, isActive)}
              >
                <item.icon className="h-5 w-5" />
                <span className="font-medium">{t(item.labelKey)}</span>
              </Link>
            );
          })}
          {/* LOCALE.1: the app's language, named in the other one (the slide-out menu's line). */}
          <button
            type="button"
            lang={language === 'es' ? 'en' : 'es'}
            data-testid="sidebar-language"
            onClick={() => setLanguage(language === 'es' ? 'en' : 'es')}
            className={navItemClasses({ path: '', labelKey: '', icon: Globe }, false)}
          >
            <Globe className="h-5 w-5" />
            <span className="font-medium">{t(language === 'es' ? 'settings.languageEn' : 'settings.languageEs')}</span>
          </button>
        </nav>

        {/* Profile Completion Indicator */}
        <ProfileCompletionIndicator />

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-border">
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground"
            onClick={handleSignOut}
          >
            <LogOut className="h-5 w-5" />
            {t('dashLayout.signOut')}
          </Button>
          <div className="mt-2 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Link to="/terms" className="transition-colors hover:text-foreground">{t('footer.terms')}</Link>
            <span aria-hidden="true">·</span>
            <Link to="/privacy" className="transition-colors hover:text-foreground">{t('footer.privacy')}</Link>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-50 h-16 bg-card border-b border-border flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <span className="text-xl font-bold">
            <span className="text-foreground">Titi</span>
            <span className="italic text-primary">Links</span>
          </span>
          {userPlan === 'Free' ? (
            <Popover>
              <PopoverTrigger asChild>
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1 py-0 font-semibold ${planBadgeStyles[userPlan]}`}
                >
                  {t('dashLayout.planFree')}
                </Badge>
              </PopoverTrigger>
              <PopoverContent className="w-60 p-3" align="start">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Zap className="h-3.5 w-3.5 text-primary" />
                    <span className="font-semibold text-xs">{t('dashLayout.upgradePlan')}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {t('dashLayout.unlockFeaturesMobile')}
                  </p>
                  <Link to="/dashboard/upgrade" data-testid="plan-badge-view-plans">
                    <Button size="sm" className="w-full text-xs h-7 gap-1">
                      {t('dashLayout.viewPlans')} <ArrowRight className="h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              </PopoverContent>
            </Popover>
          ) : (
            <Badge
              variant="outline"
              className={`text-[9px] px-1 py-0 font-semibold ${planBadgeStyles[userPlan]}`}
            >
              <Crown className="h-2 w-2 mr-0.5" />
              {userPlan}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isEditorPage && onAddContent && (
            <button
              onClick={onAddContent}
              className="text-xs font-bold px-3 py-1.5 rounded-full bg-[#C9A55C] text-[#0e0c09] active:scale-95 transition-transform"
            >
              {t('dashLayout.editProfile')}
            </button>
          )}
          {isEditorPage && pageHandle && (
            <button
              onClick={onViewLive ?? (() => window.open(`/${pageHandle}`, '_blank'))}
              className="text-xs px-3 py-1.5 rounded-full border border-border text-muted-foreground active:scale-95 transition-transform"
            >
              {t('dashLayout.viewLive')} ↗
            </button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </Button>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      {mobileMenuOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="lg:hidden fixed inset-0 z-40 bg-background/80 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Slide-out Menu */}
      {mobileMenuOpen && (
        <motion.aside
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="lg:hidden fixed top-16 right-0 bottom-0 z-50 w-64 bg-card border-l border-border"
        >
          <nav className="flex flex-col gap-1 p-4">
            {navItems.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  data-testid={item.gold ? 'nav-upgrade' : undefined}
                  className={navItemClasses(item, isActive)}
                >
                  <item.icon className="h-5 w-5" />
                  <span className="font-medium">{t(item.labelKey)}</span>
                </Link>
              );
            })}
            {/* LOCALE.1: the app's language, named in the other one. The menu stays open. */}
            <button
              type="button"
              lang={language === 'es' ? 'en' : 'es'}
              data-testid="menu-language"
              onClick={() => setLanguage(language === 'es' ? 'en' : 'es')}
              className={navItemClasses({ path: '', labelKey: '', icon: Globe }, false)}
            >
              <Globe className="h-5 w-5" />
              <span className="font-medium">{t(language === 'es' ? 'settings.languageEn' : 'settings.languageEs')}</span>
            </button>
            <Button
              variant="ghost"
              className="justify-start gap-3 text-muted-foreground hover:text-foreground mt-4"
              onClick={handleSignOut}
            >
              <LogOut className="h-5 w-5" />
              {t('dashLayout.signOut')}
            </Button>
            <div className="mt-3 flex items-center gap-2 px-3 text-xs text-muted-foreground">
              <Link to="/terms" className="transition-colors hover:text-foreground">{t('footer.terms')}</Link>
              <span aria-hidden="true">·</span>
              <Link to="/privacy" className="transition-colors hover:text-foreground">{t('footer.privacy')}</Link>
            </div>
          </nav>
        </motion.aside>
      )}

      {/* Mobile Live Preview Overlay */}
      {showLivePreview && pageHandle && (
        <div className="lg:hidden fixed inset-0 z-[200] bg-black flex flex-col">
          <div className="flex items-center gap-3 px-4 py-3 bg-card border-b border-border">
            <button
              onClick={() => setShowLivePreview(false)}
              className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
              {t('dashLayout.back')}
            </button>
            <span className="text-xs text-muted-foreground ml-auto">/{pageHandle}</span>
          </div>
          <iframe
            src={`/${pageHandle}`}
            className="flex-1 w-full border-0"
            title={t('dashLayout.livePreview')}
          />
        </div>
      )}

      {/* Mobile Bottom Navigation — hidden on editor page (use top-bar hamburger instead, link.me-style) */}
      {!isEditorPage && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border safe-bottom">
          <div className="flex items-center justify-around py-2">
            {navItems.filter((item) => BOTTOM_NAV_PATHS.has(item.path)).slice(0, 5).map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex flex-col items-center gap-1 p-2 rounded-lg transition-all ${
                    isActive ? 'text-primary' : 'text-muted-foreground'
                  }`}
                >
                  <item.icon className="h-5 w-5" />
                  <span className="text-xs font-medium">{t(item.labelKey).split(' ')[0]}</span>
                </Link>
              );
            })}
            {pageHandle && (
              <button
                onClick={() => setShowLivePreview(true)}
                className="flex flex-col items-center gap-1 p-2 rounded-lg transition-all text-muted-foreground hover:text-primary"
              >
                <Eye className="h-5 w-5" />
                <span className="text-xs font-medium">{t('dashLayout.live')}</span>
              </button>
            )}
          </div>
        </nav>
      )}

      {/* Main Content */}
      <main className={`lg:pl-64 pt-16 lg:pt-0 ${isEditorPage ? '' : 'pb-20'} lg:pb-0 min-h-screen scrollbar-hide-mobile ${isEditorPage ? 'overflow-x-clip' : 'overflow-x-hidden'}`}>
        <div className={`p-4 lg:p-8 ${isEditorPage ? 'overflow-x-clip' : 'overflow-x-hidden'}`}>
          {children}
        </div>
      </main>

      {/* Mobile scroll indicator shadow with animated chevron — hidden on editor page (no bottom nav above which to anchor) */}
      {!isEditorPage && (
        <div
          className={`lg:hidden fixed bottom-16 left-0 right-0 h-16 pointer-events-none transition-opacity duration-300 flex flex-col items-center justify-end pb-1 ${
            showScrollIndicator ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background: 'linear-gradient(to top, hsl(var(--background)) 0%, transparent 100%)'
          }}
        >
          <ChevronDown className="w-5 h-5 text-muted-foreground animate-bounce" />
        </div>
      )}
    </div>
  );
}
