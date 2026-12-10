import React, { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';
import { useBusiness } from '@/src/Business/lib/businessContext';
import { findRouteContext } from '@/src/Business/lib/nav';
import { PermissionGate } from '@/src/Business/components/ui/Primitives';
import { WhatsAppSendModal } from '@/src/Business/components/ui/WhatsAppSendModal';

export function BusinessLayout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const { authenticated, whatsAppTarget, closeWhatsAppModal } = useBusiness();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!authenticated) {
    return <Navigate to="/business/login" replace />;
  }

  const { group } = findRouteContext(pathname);
  const isFullScreenPos = pathname.startsWith('/business/pos/terminal');
  const isHubPage = pathname === '/business/hub' || pathname === '/business/home';

  if (isFullScreenPos) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] dark:bg-background text-foreground print:bg-white print:text-slate-900">
        <PermissionGate module={group.module}>{children}</PermissionGate>
        <WhatsAppSendModal target={whatsAppTarget} onClose={closeWhatsAppModal} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] dark:bg-background text-foreground print:bg-white print:text-slate-900">
      {!isHubPage && (
        <div className="print:hidden">
          <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="print:hidden">
          <TopHeader onOpenMobile={() => setMobileOpen(true)} />
        </div>
        <main className="flex-1 w-full max-w-[1560px] mx-auto px-4 lg:px-7 py-6 print:max-w-none print:p-0">
          <PermissionGate module={group.module}>{children}</PermissionGate>
        </main>
        <footer className="print:hidden border-t border-border py-3.5 px-6 text-center text-[11.5px] text-muted-foreground">
          GanacsiPro · Your Business. Under Control. — shared data layer with the GanacsiPro mobile app.
        </footer>
      </div>

      <WhatsAppSendModal target={whatsAppTarget} onClose={closeWhatsAppModal} />
    </div>
  );
}
