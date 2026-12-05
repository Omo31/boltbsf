import { useState, type ReactNode } from 'react'

export interface TabItem {
  key: string
  label: string
  badge?: number
  content: ReactNode
}

interface TabsProps {
  items: TabItem[]
  defaultTab?: string
}

export function Tabs({ items, defaultTab }: TabsProps) {
  const [activeTab, setActiveTab] = useState(defaultTab ?? items[0]?.key)

  const activeItem = items.find((item) => item.key === activeTab) ?? items[0]

  return (
    <div className="tabs">
      <div className="tabs__bar">
        {items.map((item) => (
          <button
            key={item.key}
            className={`tabs__btn ${activeTab === item.key ? 'tabs__btn--active' : ''}`}
            onClick={() => setActiveTab(item.key)}
          >
            {item.label}
            {item.badge !== undefined && item.badge > 0 && (
              <span className="tabs__badge">{item.badge}</span>
            )}
          </button>
        ))}
      </div>
      <div className="tabs__content">
        {activeItem?.content}
      </div>
    </div>
  )
}
