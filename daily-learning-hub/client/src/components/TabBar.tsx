interface Tab {
  id: string;
  label: string;
  icon: React.ReactNode;
  color: string;
}

interface TabBarProps {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
}

export default function TabBar({ tabs, activeTab, onTabChange }: TabBarProps) {
  return (
    <nav role="tablist" style={{ display: 'flex', gap: '4px' }}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onTabChange(tab.id)}
            className="relative flex items-center gap-1.5 px-4 py-2 font-medium transition-all cursor-pointer rounded-md"
            style={{
              fontSize: '20px',
              color: isActive ? tab.color : 'var(--inactive)',
              fontWeight: isActive ? 600 : 500,
              background: isActive ? `${tab.color}15` : 'transparent',
            }}
            onMouseEnter={(e) => {
              if (!isActive) { e.currentTarget.style.color = tab.color; e.currentTarget.style.background = `${tab.color}0a`; }
            }}
            onMouseLeave={(e) => {
              if (!isActive) { e.currentTarget.style.color = 'var(--inactive)'; e.currentTarget.style.background = 'transparent'; }
            }}
          >
            <span style={{ fontSize: '16px' }}>{tab.icon}</span>
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
