import React from 'react';
import {
  FileText,
  Calendar,
  Boxes,
  DollarSign,
  Users,
  Settings,
  ShieldCheck,
  Zap,
  Hammer,
  LogOut,
  Crown,
  Sparkles,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { canView, getRoleMeta, StationRoleId } from '../lib/rbac/permissions';
import { BrandLogo } from './BrandLogo';

export type MainNavTab =
  | 'owner_hub'
  | 'daily_orders'
  | 'quotes'
  | 'laser_station'
  | 'toppers_svg'
  | 'carpentry_hub'
  | 'inventory'
  | 'finances'
  | 'clients'
  | 'hr';

export const MAIN_NAV_LABELS: Record<MainNavTab, string> = {
  owner_hub: 'Mi Taller & Supervisión SJ',
  daily_orders: 'Órdenes del día',
  quotes: 'Cotizador & Vitrina',
  laser_station: 'Cola Láser',
  toppers_svg: 'Planos .SVG',
  carpentry_hub: 'Taller El Artesano',
  inventory: 'Inventario & Compras',
  finances: 'Contabilidad & Caja',
  clients: 'Clientes CRM',
  hr: 'Asistencia & Equipo',
};

export interface NavItemConfig {
  id: MainNavTab;
  label: string;
  mobileShortLabel: string;
  roleLabels?: Partial<Record<StationRoleId, string>>;
  roleMobileLabels?: Partial<Record<StationRoleId, string>>;
  icon: React.FC<{ className?: string }>;
  visible: boolean;
  badge?: number;
}

export function buildNavItemsForRole(
  workstationProfile: StationRoleId,
  pendingApprovalsCount: number
): NavItemConfig[] {
  const items: NavItemConfig[] = [
    {
      id: 'owner_hub',
      label: 'Dirección Dual',
      mobileShortLabel: 'Inicio',
      roleLabels: {
        dueno: 'Mi Taller & Superv. SJ',
        admin_tecnico: 'Tablero Dueño Dual',
      },
      icon: Crown,
      visible: canView(workstationProfile, 'owner_hub'),
      badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
    },
    {
      id: 'quotes',
      label: 'Cotizador',
      mobileShortLabel: 'Cotizar',
      roleLabels: {
        dueno: 'Cotizador Melamina / SJ',
        mostrador: 'Cotizador & Vitrina',
        admin_tecnico: 'Cotizador & Fórmulas',
      },
      icon: FileText,
      visible: canView(workstationProfile, 'quoter_sj'),
    },
    {
      id: 'daily_orders',
      label: 'Órdenes',
      mobileShortLabel: 'Órdenes',
      roleLabels: {
        dueno: 'Órdenes (Artesano / SJ)',
        mostrador: 'Kanban Pedidos SJ',
        operador_laser: 'Órdenes Láser SJ',
        auxiliar_carpinteria: 'Kanban El Artesano',
        admin_tecnico: 'Órdenes & Kanban',
      },
      roleMobileLabels: {
        auxiliar_carpinteria: 'Obras',
      },
      icon: Calendar,
      visible:
        canView(workstationProfile, 'orders_sj') ||
        workstationProfile === 'auxiliar_carpinteria',
    },
    {
      id: 'laser_station',
      label: 'Cola Láser',
      mobileShortLabel: 'Cola Láser',
      icon: Zap,
      visible: canView(workstationProfile, 'laser_station'),
    },
    {
      id: 'toppers_svg',
      label: 'Planos .SVG',
      mobileShortLabel: 'Planos .SVG',
      icon: Sparkles,
      visible: canView(workstationProfile, 'toppers_svg'),
    },
    {
      id: 'carpentry_hub',
      label: 'Despiece 2D',
      mobileShortLabel: 'Despiece',
      roleLabels: {
        dueno: 'Despiece & Melamina',
        auxiliar_carpinteria: 'Despiece 2D & Obras',
        admin_tecnico: 'Taller El Artesano',
      },
      icon: Hammer,
      visible: canView(workstationProfile, 'artesano_taller'),
    },
    {
      id: 'finances',
      label: 'Finanzas & Caja',
      mobileShortLabel: 'Caja',
      roleLabels: {
        dueno: 'Caja Artesano / Superv. SJ',
        mostrador: 'Caja / Vitrina SJ',
        admin_tecnico: 'Contabilidad Dual',
      },
      roleMobileLabels: {
        mostrador: 'Caja/Vitrina',
      },
      icon: DollarSign,
      visible: canView(workstationProfile, 'finances'),
    },
    {
      id: 'inventory',
      label: 'Inventario',
      mobileShortLabel: 'Stock',
      roleLabels: {
        dueno: 'Inventario & Compras',
        mostrador: 'Stock SJ (Lectura)',
        operador_laser: 'Banco de Retales',
        auxiliar_carpinteria: 'Consumo Herrajes',
        admin_tecnico: 'Inventario & Compras',
      },
      roleMobileLabels: {
        operador_laser: 'Retales',
        auxiliar_carpinteria: 'Herrajes',
      },
      icon: Boxes,
      visible: canView(workstationProfile, 'inventory'),
    },
    {
      id: 'clients',
      label: 'Clientes CRM',
      mobileShortLabel: 'Clientes',
      roleLabels: {
        mostrador: 'Clientes SJ',
        auxiliar_carpinteria: 'Datos de Obra',
      },
      icon: Users,
      visible: canView(workstationProfile, 'crm'),
    },
    {
      id: 'hr',
      label: 'Asistencia & Equipo',
      mobileShortLabel: 'Fichaje',
      roleLabels: {
        mostrador: 'Mi Fichaje',
        operador_laser: 'Mi Fichaje',
        auxiliar_carpinteria: 'Mi Fichaje',
      },
      roleMobileLabels: {
        dueno: 'Equipo',
        admin_tecnico: 'Equipo',
      },
      icon: ShieldCheck,
      visible: canView(workstationProfile, 'hr'),
    },
  ];

  return items.filter((item) => item.visible);
}

interface SidebarProps {
  activeTab: MainNavTab;
  setActiveTab: (tab: MainNavTab) => void;
  onOpenSettings: () => void;
  isCollapsed: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onOpenSettings,
  isCollapsed,
}) => {
  const { currentUser, workstationProfile, logoutQuickSession, approvalRequests } = useWorkshop();

  const roleMeta = getRoleMeta(workstationProfile);
  const pendingApprovalsCount = approvalRequests.filter((r) => r.status === 'pendiente').length;
  const visibleItems = buildNavItemsForRole(workstationProfile, pendingApprovalsCount);

  const userInitials =
    currentUser.avatar ||
    currentUser.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');

  return (
    <aside
      className={`hidden lg:flex bg-white border-r border-[#E2ECEF] flex-col justify-between shrink-0 min-h-screen select-none no-print transition-all duration-200 ${
        isCollapsed ? 'w-[68px]' : 'w-[228px]'
      }`}
    >
      <div>
        <div className="h-1 w-full wood-oak-inlay" />

        <div className="pt-3.5 pb-3 px-3 flex flex-col items-center justify-center border-b border-[#EBF2F4]">
          {isCollapsed ? (
            <BrandLogo variant="mark" className="w-9" />
          ) : (
            <div className="w-full flex flex-col items-center">
              <BrandLogo variant="full" className="w-28" />
              <div className="text-[10px] font-bold text-[#A67744] tracking-wide mt-1 truncate">
                &amp; Taller El Artesano
              </div>
            </div>
          )}
        </div>

        <nav className="mt-3 px-2 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const displayLabel = item.roleLabels?.[workstationProfile] || item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={isCollapsed ? displayLabel : undefined}
                className={`w-full relative flex items-center gap-2.5 rounded-xl text-[13px] transition-all duration-150 ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2'
                } ${
                  isActive
                    ? 'bg-[#EAF6F9] text-[#0E5D6D] font-bold border border-[#BDE0E8]'
                    : 'text-slate-600 hover:bg-[#F5F9FA] hover:text-slate-900 font-medium border border-transparent'
                }`}
              >
                {isActive && !isCollapsed && (
                  <span className="w-1 h-5 rounded-full wood-oak-inlay absolute left-1" />
                )}
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive ? 'text-[#229BB1]' : 'text-slate-400'
                  }`}
                />
                {!isCollapsed && (
                  <span className="truncate flex-1 text-left">{displayLabel}</span>
                )}
                {!isCollapsed && item.badge && (
                  <span className="rounded-full bg-rose-600 text-white px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Profile & Admin-Only Settings */}
      <div
        className={`p-2.5 border-t border-[#EBF2F4] space-y-1.5 ${
          isCollapsed ? 'flex flex-col items-center' : ''
        }`}
      >
        <div
          className={`w-full flex items-center gap-2 rounded-xl bg-[#F8FAFB] border border-[#E2ECEF] ${
            isCollapsed ? 'p-1.5 justify-center' : 'p-2'
          }`}
        >
          <div className="w-8 h-8 rounded-lg brand-petrol-surface text-white font-extrabold text-xs flex items-center justify-center shrink-0 border border-[#C4935E]/40">
            {userInitials}
          </div>
          {!isCollapsed && (
            <div className="flex-1 min-w-0">
              <div className="text-xs font-extrabold text-slate-900 truncate">
                {currentUser.name}
              </div>
              <div className="text-[10px] font-bold text-[#198296] tracking-wide truncate">
                {roleMeta.shortLabel}
              </div>
            </div>
          )}
        </div>

        {/* Arquitectura DB, PINs y Configuración Técnica: EXCLUSIVO Admin Técnico */}
        {canView(workstationProfile, 'settings_admin') && (
          <button
            type="button"
            onClick={onOpenSettings}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-slate-600 hover:text-slate-900 hover:bg-[#F5F9FA] rounded-xl transition-colors font-semibold ${
              isCollapsed ? 'justify-center px-2' : ''
            }`}
            title="Admin Técnico · Arquitectura DB y PINs"
          >
            <Settings className="w-4 h-4 shrink-0 text-[#A67744]" />
            {!isCollapsed && <span className="truncate">Admin &amp; DB</span>}
          </button>
        )}

        <button
          type="button"
          onClick={() => logoutQuickSession()}
          className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors font-semibold ${
            isCollapsed ? 'justify-center px-2' : ''
          }`}
          title="Cerrar sesión"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!isCollapsed && <span>Salir</span>}
        </button>
      </div>
    </aside>
  );
};
