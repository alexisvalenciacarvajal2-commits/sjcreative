/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { WorkshopProvider, useWorkshop } from './context/WorkshopContext';
import { AuthGate } from './components/AuthGate';
import {
  Sidebar,
  MainNavTab,
  MAIN_NAV_LABELS,
  buildNavItemsForRole,
} from './components/Sidebar';
import { OwnerHubView } from './components/OwnerHubView';
import { DailyOrdersView } from './components/DailyOrdersView';
import { QuoterView } from './components/QuoterView';
import { LaserQueueView } from './components/LaserQueueView';
import { DespieceView, IncomingDespiecePayload } from './components/DespieceView';
import type { AttachedSvgTransfer } from './components/TopperSvgPlannerView';

const TopperSvgPlannerView = lazy(() =>
  import('./components/TopperSvgPlannerView').then((m) => ({ default: m.TopperSvgPlannerView }))
);
import { CarpentryStationView } from './components/CarpentryStationView';
import { InventoryView } from './components/InventoryView';
import { FinancesView } from './components/FinancesView';
import { ClientsView } from './components/ClientsView';
import { HRView } from './components/HRView';
import { AIAssistantModal } from './components/AIAssistantModal';
import { SettingsModal } from './components/SettingsModal';
import { WhatsAppQuoteModal } from './components/WhatsAppQuoteModal';
import { QuotePrintModal, JobTicketModal } from './components/PrintModals';
import { CounterNotificationsBell } from './components/CounterNotificationsBell';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { StationSwitcherModal } from './components/StationSwitcherModal';
import { BrandLogo } from './components/BrandLogo';
import { CatalogView } from './components/CatalogView';
import { canView, getRoleMeta, StationRoleId } from './lib/rbac/permissions';
import { Quote, WorkOrder } from './types';
import {
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  LayoutGrid,
  Hammer,
  ArrowLeftRight,
  CheckCircle2,
  LogOut,
  Clock,
  Menu,
  Boxes,
  Settings,
  Zap,
  ShoppingBag,
} from 'lucide-react';

const ENABLE_AI_ASSISTANT = import.meta.env.VITE_ENABLE_AI_ASSISTANT === 'true';

function getAllowedTabsForRole(role: StationRoleId): MainNavTab[] {
  const tabs: MainNavTab[] = [];
  if (canView(role, 'owner_hub')) tabs.push('owner_hub');
  if (canView(role, 'quoter_sj')) tabs.push('quotes');
  if (canView(role, 'orders_sj') || role === 'auxiliar_carpinteria') tabs.push('daily_orders');
  if (canView(role, 'laser_station')) tabs.push('laser_station');
  if (canView(role, 'toppers_svg')) tabs.push('toppers_svg');
  if (canView(role, 'artesano_taller')) tabs.push('carpentry_hub');
  if (canView(role, 'finances')) tabs.push('finances');
  if (canView(role, 'inventory')) tabs.push('inventory');
  if (canView(role, 'crm')) tabs.push('clients');
  if (canView(role, 'hr')) tabs.push('hr');
  return tabs;
}

function getDefaultTabForRole(role: StationRoleId): MainNavTab {
  if (role === 'dueno') return 'owner_hub';
  if (role === 'mostrador') return 'quotes';
  if (role === 'operador_laser') return 'laser_station';
  if (role === 'auxiliar_carpinteria') return 'daily_orders';
  return 'owner_hub';
}

function MainApp() {
  const {
    currentUser,
    workstationProfile,
    settings,
    notifications,
    approvalRequests,
    markNotificationRead,
    quickSession,
    logoutQuickSession,
    toast,
    dismissToast,
  } = useWorkshop();

  const [activeTab, setActiveTab] = useState<MainNavTab>(() =>
    getDefaultTabForRole(workstationProfile)
  );
  const [carpentrySubTab, setCarpentrySubTab] = useState<'despiece' | 'orders'>('despiece');
  const [incomingDespiece, setIncomingDespiece] = useState<IncomingDespiecePayload | null>(null);
  const [incomingQuoterSvg, setIncomingQuoterSvg] = useState<
    (AttachedSvgTransfer & { key: number }) | null
  >(null);
  const [focusOrderId, setFocusOrderId] = useState<string | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // Enforce strict RBAC tab redirection whenever workstationProfile changes
  useEffect(() => {
    setIsMobileDrawerOpen(false);
    const allowed = getAllowedTabsForRole(workstationProfile);
    setActiveTab((prev) =>
      allowed.includes(prev) ? prev : getDefaultTabForRole(workstationProfile)
    );
  }, [workstationProfile]);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sj_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const selectTab = (tab: MainNavTab) => {
    setActiveTab(tab);
    setIsMobileDrawerOpen(false);
    if (tab === 'laser_station' || tab === 'toppers_svg') {
      setIsSidebarCollapsed(true);
    }
  };

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sj_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const [isAIOpen, setIsAIOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isStationSwitcherOpen, setIsStationSwitcherOpen] = useState(false);
  const [whatsAppQuote, setWhatsAppQuote] = useState<Quote | null>(null);
  const [printQuote, setPrintQuote] = useState<Quote | null>(null);
  const [jobTicketOrder, setJobTicketOrder] = useState<WorkOrder | null>(null);

  const handleOpenInDespiece = (payload: Omit<IncomingDespiecePayload, 'key'>) => {
    setIncomingDespiece({ ...payload, key: Date.now() });
    setActiveTab('carpentry_hub');
    setCarpentrySubTab('despiece');
  };

  const handleOpenOrderInDespiece = (order: WorkOrder, targetTab: 'editor' | 'labels') => {
    const pieces = order.carpentryDespiece?.pieces || [];
    handleOpenInDespiece({
      projectTitle: order.title,
      ordenTrabajoRef: order.orderNumber,
      clientName: order.clientName,
      clientPhone: order.clientPhone,
      pieces,
      targetTab,
    });
  };

  const roleMeta = getRoleMeta(workstationProfile);
  const isLaserOperatorMode = workstationProfile === 'operador_laser';
  const isFullWidthCanvas = activeTab === 'toppers_svg';
  const isAdminTech = workstationProfile === 'admin_tecnico';
  const canOpenSettings = canView(workstationProfile, 'settings_admin');
  const pendingApprovalsCount = approvalRequests.filter((r) => r.status === 'pendiente').length;

  const allRoleNavItems = useMemo(
    () => buildNavItemsForRole(workstationProfile, pendingApprovalsCount),
    [workstationProfile, pendingApprovalsCount]
  );

  const unreadReadyNotifications = notifications.filter(
    (n) => !n.read && n.type === 'orden_lista'
  );
  const unreadPortalNotifications = notifications.filter(
    (n) => !n.read && n.type === 'nuevo_pedido_portal'
  );

  const headerTitle =
    workstationProfile === 'mostrador' && activeTab === 'finances'
      ? 'Caja del Día · SJ'
      : workstationProfile === 'mostrador' && activeTab === 'quotes'
        ? 'Cotizador & Vitrina'
        : workstationProfile === 'mostrador' && activeTab === 'daily_orders'
          ? 'Pedidos SJ'
          : workstationProfile === 'operador_laser' && activeTab === 'inventory'
            ? 'Banco de Retales · SJ'
            : workstationProfile === 'operador_laser' && activeTab === 'daily_orders'
              ? 'Cola Láser · SJ'
              : workstationProfile === 'auxiliar_carpinteria' && activeTab === 'daily_orders'
                ? 'Obras · El Artesano'
                : workstationProfile === 'auxiliar_carpinteria' && activeTab === 'clients'
                  ? 'Datos de Obra'
                  : activeTab === 'hr' &&
                      (workstationProfile === 'mostrador' ||
                        workstationProfile === 'operador_laser' ||
                        workstationProfile === 'auxiliar_carpinteria')
                    ? 'Mi Fichaje'
                    : MAIN_NAV_LABELS[activeTab];

  const userInitials =
    currentUser.avatar ||
    currentUser.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');

  // Portal Público de Clientes (/portal o #/portal) aislado fuera de AuthGate y reactivo a navegación
  const checkIsPublicPortal = () =>
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/portal') ||
      window.location.hash.startsWith('#/portal'));

  const [isPublicClientPortal, setIsPublicClientPortal] = useState<boolean>(checkIsPublicPortal);

  useEffect(() => {
    // Redirección limpia para rutas desconocidas en SPA (HostGator):
    // Si no es '/', '/index.html', ni '/portal*', redirige a '/portal' (sin sesión) o '/' (con sesión).
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      const isKnown =
        path === '/' ||
        path === '/index.html' ||
        path === '/portal' ||
        path.startsWith('/portal/');
      if (!isKnown) {
        const target = quickSession ? '/' : '/portal';
        try {
          window.history.replaceState({}, '', target);
        } catch {
          // ignore sandbox history restriction
        }
        setIsPublicClientPortal(target === '/portal');
      }
    }

    const handleRouteChange = () => setIsPublicClientPortal(checkIsPublicPortal());
    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener('popstate', handleRouteChange);
    return () => {
      window.removeEventListener('hashchange', handleRouteChange);
      window.removeEventListener('popstate', handleRouteChange);
    };
  }, [quickSession]);

  if (isPublicClientPortal) {
    return (
      <div className="min-h-[100dvh] bg-[#FAF9F6] text-slate-900 overflow-x-hidden antialiased">
        <OfflineIndicator />
        <CatalogView publicMode />
      </div>
    );
  }

  return (
    <AuthGate>
      <OfflineIndicator />

      <div className="min-h-[100dvh] bg-[#F8FAFB] text-slate-800 flex font-sans antialiased overflow-x-hidden">
        {/* Desktop Sidebar (hidden on <1024px; Operador Láser uses full-width desktop layout) */}
        {!isLaserOperatorMode && (
          <Sidebar
            activeTab={activeTab}
            setActiveTab={selectTab}
            onOpenSettings={() => setIsSettingsOpen(true)}
            isCollapsed={isSidebarCollapsed}
          />
        )}

        <div className="flex-1 flex flex-col min-w-0 min-h-[100dvh] overflow-x-hidden">
          <div className="h-1 w-full wood-oak-inlay shrink-0 no-print" />

          {/* Clean Single-Row Top Bar */}
          <header className="h-14 bg-white/95 border-b border-[#E2ECEF] px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0 no-print sticky top-0 z-20 backdrop-blur-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Mobile Drawer Button (<1024px) */}
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl text-slate-600 hover:text-[#0E5D6D] hover:bg-[#EAF6F9] flex items-center justify-center border border-[#E2ECEF] shrink-0"
                aria-label="Abrir menú de módulos"
              >
                <Menu className="w-4 h-4" />
              </button>

              {isLaserOperatorMode ? (
                <div className="flex items-center gap-2 min-w-0">
                  <BrandLogo variant="mark" className="w-7 shrink-0 hidden sm:block" />
                  <span className="text-sm font-extrabold text-slate-900 tracking-tight truncate">
                    {headerTitle}
                  </span>
                </div>
              ) : (
                <>
                  {/* Desktop Sidebar Collapse Toggle */}
                  <button
                    type="button"
                    onClick={toggleSidebar}
                    className="hidden lg:flex p-2 rounded-xl text-slate-500 hover:text-[#16798C] hover:bg-[#EAF6F9] transition-colors items-center gap-1.5 font-medium text-xs border border-[#E2ECEF] shrink-0"
                    title={isSidebarCollapsed ? 'Desplegar menú lateral' : 'Colapsar menú lateral'}
                  >
                    {isSidebarCollapsed ? (
                      <PanelLeftOpen className="w-4 h-4 text-[#229BB1]" />
                    ) : (
                      <PanelLeftClose className="w-4 h-4 text-slate-500" />
                    )}
                  </button>

                  <div className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight truncate">
                    {headerTitle}
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Desktop Switcher for Operador Láser (3 focused sections ONLY) */}
              {isLaserOperatorMode && (
                <div className="hidden lg:inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200 bg-slate-50">
                  {[
                    { id: 'laser_station' as MainNavTab, label: 'Cola Láser', Icon: Zap },
                    { id: 'inventory' as MainNavTab, label: 'Retales', Icon: Boxes },
                    { id: 'hr' as MainNavTab, label: 'Fichaje', Icon: Clock },
                  ].map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectTab(id)}
                      className={`min-h-[30px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                        activeTab === id
                          ? 'bg-white text-[#0E5D6D] shadow-2xs border border-[#BDE0E8]'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-[#179BAE] shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Active Role Badge (desktop only) */}
              <span
                className={`hidden xl:inline-flex items-center rounded-xl border px-2.5 py-1 text-[11px] font-extrabold ${roleMeta.badgeClass}`}
              >
                {roleMeta.shortLabel}
              </span>

              {!isLaserOperatorMode && (
                <div className="hidden sm:block">
                  <PWAInstallButton compact />
                </div>
              )}

              {!isLaserOperatorMode && workstationProfile !== 'auxiliar_carpinteria' && (
                <CounterNotificationsBell
                  onNavigateToOrders={(orderId) => {
                    if (orderId) setFocusOrderId(orderId);
                    selectTab('daily_orders');
                  }}
                />
              )}

              {/* Compact Station Switcher Trigger */}
              <button
                type="button"
                onClick={() => setIsStationSwitcherOpen(true)}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-xl border border-[#DAE6EA] bg-[#F8FAFB] hover:bg-[#EAF6F9] hover:border-[#229BB1] text-slate-700 hover:text-[#0E5D6D] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                title="Cambiar estación / perfil"
              >
                <span className="w-6 h-6 rounded-lg brand-petrol-surface text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 sm:hidden">
                  {userInitials}
                </span>
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#179BAE] shrink-0 hidden sm:block" />
                <span className="hidden sm:inline">Cambiar Usuario</span>
              </button>

              {isLaserOperatorMode && (
                <button
                  type="button"
                  onClick={() => logoutQuickSession()}
                  className="hidden lg:inline-flex min-h-[36px] px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-600 text-slate-500 text-xs font-semibold items-center gap-1"
                  title="Cerrar sesión"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Salir</span>
                </button>
              )}
            </div>
          </header>

          {/* Live Portal Público Order Banner for Mostrador / Dueño / Admin */}
          {!isLaserOperatorMode &&
            workstationProfile !== 'auxiliar_carpinteria' &&
            unreadPortalNotifications.length > 0 && (
              <div className="bg-amber-50 border-b border-amber-200 px-3 sm:px-6 py-2 no-print">
                <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-amber-950 font-semibold min-w-0">
                    <ShoppingBag className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="truncate">{unreadPortalNotifications[0].message}</span>
                    {unreadPortalNotifications.length > 1 && (
                      <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-950 shrink-0">
                        +{unreadPortalNotifications.length - 1}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const target = unreadPortalNotifications[0];
                        markNotificationRead(target.id);
                        setFocusOrderId(target.orderId);
                        selectTab('daily_orders');
                      }}
                      className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-[11px] font-bold whitespace-nowrap"
                    >
                      Validar abono
                    </button>
                    <button
                      type="button"
                      onClick={() => markNotificationRead(unreadPortalNotifications[0].id)}
                      className="rounded-lg p-1 text-amber-800 hover:bg-amber-100"
                      aria-label="Descartar aviso portal"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

          {/* Live Laser-Ready Banner for Mostrador / Dueño / Admin */}
          {!isLaserOperatorMode &&
            workstationProfile !== 'auxiliar_carpinteria' &&
            unreadReadyNotifications.length > 0 && (
              <div className="bg-emerald-50 border-b border-emerald-200 px-3 sm:px-6 py-2 no-print">
                <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-emerald-900 font-semibold min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">{unreadReadyNotifications[0].message}</span>
                    {unreadReadyNotifications.length > 1 && (
                      <span className="rounded bg-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900 shrink-0">
                        +{unreadReadyNotifications.length - 1}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const target = unreadReadyNotifications[0];
                        markNotificationRead(target.id);
                        setFocusOrderId(target.orderId);
                        selectTab('daily_orders');
                      }}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold whitespace-nowrap"
                    >
                      Ver pedido
                    </button>
                    <button
                      type="button"
                      onClick={() => markNotificationRead(unreadReadyNotifications[0].id)}
                      className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
                      aria-label="Descartar aviso"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

          {/* Main Workspace */}
          <main className="flex-1 min-w-0 px-3 sm:px-6 pt-4 pb-24 sm:pb-10 overflow-x-hidden">
            <div className={isFullWidthCanvas ? 'w-full max-w-none' : 'max-w-7xl w-full mx-auto'}>
            {activeTab === 'owner_hub' && canView(workstationProfile, 'owner_hub') && (
              <OwnerHubView onNavigateTab={selectTab} />
            )}

            {activeTab === 'daily_orders' &&
              (canView(workstationProfile, 'orders_sj') ||
                workstationProfile === 'auxiliar_carpinteria') && (
                <DailyOrdersView
                  onOpenJobTicket={(order) => setJobTicketOrder(order)}
                  focusOrderId={focusOrderId}
                  onFocusOrderConsumed={() => setFocusOrderId(null)}
                />
              )}

            {activeTab === 'quotes' && canView(workstationProfile, 'quoter_sj') && (
              <QuoterView
                onOpenWhatsApp={(q) => setWhatsAppQuote(q)}
                onOpenPrint={(q) => setPrintQuote(q)}
                onConvertedToOrder={(orderId) => {
                  setFocusOrderId(orderId);
                  selectTab('daily_orders');
                }}
                incomingSvg={incomingQuoterSvg}
                onIncomingSvgConsumed={() => setIncomingQuoterSvg(null)}
                onOpenInDespiece={handleOpenInDespiece}
              />
            )}

            {activeTab === 'laser_station' &&
              canView(workstationProfile, 'laser_station') && (
                <LaserQueueView onOpenOffcuts={() => selectTab('inventory')} />
              )}

            {activeTab === 'toppers_svg' && canView(workstationProfile, 'toppers_svg') && (
              <Suspense
                fallback={
                  <div className="min-h-[320px] flex items-center justify-center text-sm font-semibold text-slate-600 bg-white rounded-2xl border border-stone-200">
                    Abriendo Planos .SVG...
                  </div>
                }
              >
                <TopperSvgPlannerView
                  onAttachToQuoter={
                    canView(workstationProfile, 'quoter_sj')
                      ? (payload) => {
                          setIncomingQuoterSvg({ ...payload, key: Date.now() });
                          selectTab('quotes');
                        }
                      : undefined
                  }
                />
              </Suspense>
            )}

            {activeTab === 'carpentry_hub' &&
              canView(workstationProfile, 'artesano_taller') && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 no-print">
                    <div>
                      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                        Taller El Artesano
                      </h1>
                      {workstationProfile === 'auxiliar_carpinteria' && (
                        <p className="text-xs font-semibold text-orange-700">
                          Despiece y ejecución sin precios
                        </p>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs">
                      <button
                        type="button"
                        onClick={() => setCarpentrySubTab('despiece')}
                        className={`min-h-[36px] px-3.5 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          carpentrySubTab === 'despiece'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Despiece 2D</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCarpentrySubTab('orders')}
                        className={`min-h-[36px] px-3.5 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          carpentrySubTab === 'orders'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Hammer className="w-3.5 h-3.5" />
                        <span>Obras</span>
                      </button>
                    </div>
                  </div>

                  {carpentrySubTab === 'despiece' ? (
                    <DespieceView
                      compactHeader
                      incomingDespiece={incomingDespiece}
                      onOrderCreated={() => selectTab('daily_orders')}
                    />
                  ) : (
                    <CarpentryStationView
                      onOpenOrderInDespiece={handleOpenOrderInDespiece}
                    />
                  )}
                </div>
              )}

            {activeTab === 'inventory' && canView(workstationProfile, 'inventory') && (
              <InventoryView />
            )}

            {activeTab === 'finances' && canView(workstationProfile, 'finances') && (
              <FinancesView />
            )}

            {activeTab === 'clients' && canView(workstationProfile, 'crm') && <ClientsView />}

            {activeTab === 'hr' && canView(workstationProfile, 'hr') && <HRView />}
            </div>
          </main>
        </div>

        {/* Mobile Slide-Over Drawer for All Role Modules & Quick Actions */}
        {isMobileDrawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex no-print">
            <div
              className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
              onClick={() => setIsMobileDrawerOpen(false)}
            />
            <div className="relative z-10 w-[82vw] max-w-[300px] bg-white h-full shadow-2xl flex flex-col justify-between pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
              <div className="overflow-y-auto">
                <div className="h-1 w-full wood-oak-inlay" />
                <div className="px-4 py-3.5 border-b border-[#EBF2F4] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BrandLogo variant="mark" className="w-8 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 truncate">
                        {currentUser.name}
                      </div>
                      <div className="text-[10px] font-bold text-[#198296] truncate">
                        {roleMeta.shortLabel}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="min-h-[36px] min-w-[36px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center"
                    aria-label="Cerrar menú"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* All Role Modules */}
                <div className="p-3 space-y-1">
                  <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Módulos de estación
                  </div>
                  {allRoleNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    const displayLabel = item.roleLabels?.[workstationProfile] || item.label;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectTab(item.id)}
                        className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                          isActive
                            ? 'bg-[#EAF6F9] text-[#0E5D6D] border border-[#BDE0E8]'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-[#229BB1]' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate flex-1 text-left">{displayLabel}</span>
                        {item.badge && (
                          <span className="rounded-full bg-rose-600 text-white px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Configuration & Admin tools inside mobile drawer */}
                {canOpenSettings && (
                  <div className="px-3 pb-3 space-y-1 border-t border-slate-100 pt-2.5">
                    <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Administración
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileDrawerOpen(false);
                        setIsSettingsOpen(true);
                      }}
                      className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Settings className="w-4 h-4 text-[#A67744]" />
                      <span>Tarifas &amp; Configuración</span>
                    </button>
                    {ENABLE_AI_ASSISTANT && isAdminTech && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileDrawerOpen(false);
                          setIsAIOpen(true);
                        }}
                        className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Sparkles className="w-4 h-4 text-[#229BB1]" />
                        <span>Asistente Técnico</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="p-3 border-t border-[#EBF2F4] space-y-2 bg-[#F8FAFB]">
                {!isLaserOperatorMode && <PWAInstallButton compact />}
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileDrawerOpen(false);
                    setIsStationSwitcherOpen(true);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DAE6EA] bg-white text-slate-700 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#179BAE]" />
                  <span>Cambiar Usuario</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileDrawerOpen(false);
                    logoutQuickSession();
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Global Toast Notification Banner */}
        {toast && (
          <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-50 no-print w-[92%] max-w-md">
            <div
              className={`px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold flex items-center justify-between gap-3 ${
                toast.type === 'error'
                  ? 'bg-red-600 text-white border-red-700'
                  : toast.type === 'warning'
                    ? 'bg-amber-500 text-slate-950 border-amber-600'
                    : toast.type === 'success'
                      ? 'bg-slate-900 text-white border-slate-800'
                      : 'bg-[#179BAE] text-white border-cyan-700'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={dismissToast}
                className="p-1 opacity-80 hover:opacity-100 shrink-0"
                aria-label="Cerrar notificación"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Floating Technical Assistant Button: only when backend AI is explicitly enabled */}
        {ENABLE_AI_ASSISTANT && isAdminTech && (
          <div className="hidden lg:block fixed bottom-6 right-6 z-40 no-print">
            <button
              type="button"
              onClick={() => setIsAIOpen(true)}
              className="px-4 py-2.5 rounded-2xl brand-petrol-surface hover:brightness-110 text-white text-xs font-bold shadow-lg flex items-center gap-2 transition-all border border-[#C4935E]/50"
            >
              <Sparkles className="w-4 h-4 text-[#E3BA8A]" />
              <span>Asistente Técnico</span>
            </button>
          </div>
        )}

        {/* Modals */}
        <StationSwitcherModal
          isOpen={isStationSwitcherOpen}
          onClose={() => setIsStationSwitcherOpen(false)}
        />
        {ENABLE_AI_ASSISTANT && isAdminTech && (
          <AIAssistantModal isOpen={isAIOpen} onClose={() => setIsAIOpen(false)} />
        )}
        {canOpenSettings && (
          <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
        )}
        <WhatsAppQuoteModal
          quote={whatsAppQuote}
          settings={settings}
          onClose={() => setWhatsAppQuote(null)}
        />
        <QuotePrintModal
          quote={printQuote}
          settings={settings}
          onClose={() => setPrintQuote(null)}
        />
        <JobTicketModal
          order={jobTicketOrder}
          settings={settings}
          onClose={() => setJobTicketOrder(null)}
        />
      </div>
    </AuthGate>
  );
}

export default function App() {
  return (
    <WorkshopProvider>
      <MainApp />
    </WorkshopProvider>
  );
}
