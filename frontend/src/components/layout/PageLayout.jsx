import { useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';

export default function PageLayout({
  title,
  subtitle,
  statusBadge,
  actions,
  children,
  fullHeight = false,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#263445]">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <Header
          title={title}
          subtitle={subtitle}
          statusBadge={statusBadge}
          actions={actions}
          onMenuClick={() => setMobileMenuOpen(true)}
        />

        <main
          className={
            fullHeight
              ? 'flex-1 overflow-hidden p-4 sm:p-6'
              : 'mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8'
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
