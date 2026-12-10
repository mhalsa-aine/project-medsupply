import React from 'react';
import {
  Activity,
  ArrowLeftRight,
  FileBarChart2,
  LayoutDashboard,
  Package,
  Plus,
  Settings,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';

export type NavTab =
  | 'dashboard'
  | 'inventory'
  | 'predictions'
  | 'redistribution'
  | 'procurement'
  | 'reports'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  badges: {
    predictions: number;
    redistribution: number;
    procurement: number;
  };
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'predictions', label: 'Predictions', icon: TrendingUp },
  { id: 'redistribution', label: 'Redistribution', icon: ArrowLeftRight },
  { id: 'procurement', label: 'Procurement', icon: ShoppingCart },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onSelectTab, badges }) => {
  return (
    <aside className="w-60 shrink-0 border-r border-sky-500/15 bg-[#070e1d]/95 flex flex-col justify-between p-4 select-none">
      <div>
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center pb-5 mb-4 border-b border-sky-500/15">
          <div className="relative w-12 h-12 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center shadow-lg shadow-sky-500/25 mb-2.5">
            <Plus className="w-7 h-7 text-white stroke-[3]" />
            <Activity className="w-4 h-4 text-cyan-200 absolute -bottom-1 -right-1 bg-[#070e1d] rounded-full p-0.5" />
          </div>
          <div className="text-lg font-bold tracking-tight text-white">
            Project <span className="text-sky-400">MedSupply</span>
          </div>
          <div className="text-[11px] tracking-wider uppercase text-sky-300/75 mt-0.5">
            Predict • Plan • Prevent
          </div>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const badgeCount =
              item.id === 'predictions'
                ? badges.predictions
                : item.id === 'redistribution'
                  ? badges.redistribution
                  : item.id === 'procurement'
                    ? badges.procurement
                    : 0;

            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  isActive
                    ? 'bg-gradient-to-r from-sky-500/90 to-blue-600/90 text-white shadow-md shadow-sky-500/20'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-sky-400/80'}`} />
                  {item.label}
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : item.id === 'predictions'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Motto Card matching mockup */}
      <div className="mt-6 rounded-2xl border border-sky-500/20 bg-gradient-to-b from-sky-950/50 to-slate-950/80 p-4 text-center">
        <div className="w-10 h-10 mx-auto mb-2 rounded-full bg-sky-500/15 border border-sky-400/30 flex items-center justify-center">
          <Activity className="w-5 h-5 text-sky-400" />
        </div>
        <div className="text-xs font-semibold text-slate-200 leading-snug">
          Smarter Supply.
          <br />
          Healthier Tomorrow.
        </div>
        <div className="mt-2 h-5 flex items-center justify-center">
          <svg viewBox="0 0 120 20" className="w-24 h-4 text-sky-400/80" fill="none">
            <path
              d="M0 10 H30 L38 4 L46 16 L54 2 L62 18 L70 10 H120"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </aside>
  );
};
