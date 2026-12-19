import React from 'react';
import NavigationMenu4 from '@/components/ui/navigation-menu-4';

export default function Navbar({ activePage, onNavigate, onOpenSettings, alertCount }) {
  return (
    <NavigationMenu4
      activePage={activePage}
      onNavigate={onNavigate}
      onOpenSettings={onOpenSettings}
      alertCount={alertCount}
    />
  );
}
