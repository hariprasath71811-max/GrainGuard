import React, { useState } from "react";
import { Activity, Bell, Send, Settings, Sliders } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface NavigationMenu4Props {
  activePage: string;
  onNavigate: (page: string) => void;
  onOpenSettings: () => void;
  alertCount: number;
}

const FEATURE_ITEMS = [
  {
    id: "telemetry",
    title: "Live Telemetry",
    description: "0.01s anti-corrosion pulsed ESP32 probe, DHT11 & insect risk.",
    icon: Activity,
    action: "dashboard",
  },
  {
    id: "calibration",
    title: "Moisture Calibration",
    description: "Crop-specific limits (Paddy 14%, Wheat 12%, Maize 13%, Pulses 11%).",
    icon: Sliders,
    action: "settings",
  },
  {
    id: "alerts",
    title: "Telegram Alerts",
    description: "One-tap PNG batch audit card, lot sampling logs & CSV exports.",
    icon: Send,
    action: "notifications",
  },
];

export default function NavigationMenu4({
  activePage,
  onNavigate,
  onOpenSettings,
  alertCount,
}: NavigationMenu4Props) {
  const [mobileOpen, setMobileOpen] = useState(false);

  function handleFeatureSelect(action: string) {
    setMobileOpen(false);
    if (action === "settings") {
      onOpenSettings();
    } else {
      onNavigate(action);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#2F392D] bg-[#1B211A]/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left side: Mobile Hamburger + Brand Logo + Desktop Nav */}
        <div className="flex items-center gap-3">
          {/* Mobile menu trigger */}
          <Popover open={mobileOpen} onOpenChange={setMobileOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="group size-9 md:hidden"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileOpen}
              >
                <svg
                  className="pointer-events-none"
                  width={18}
                  height={18}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path
                    d="M4 12L20 12"
                    className="origin-center -translate-y-[7px] transition-all duration-300 ease-[cubic-bezier(.5,.85,.25,1.1)] group-aria-expanded:translate-x-0 group-aria-expanded:translate-y-0 group-aria-expanded:rotate-[315deg]"
                  />
                  <path
                    d="M4 12H20"
                    className="origin-center transition-all duration-300 ease-[cubic-bezier(.5,.85,.25,1.8)] group-aria-expanded:rotate-45"
                  />
                  <path
                    d="M4 12H20"
                    className="origin-center translate-y-[7px] transition-all duration-300 ease-[cubic-bezier(.5,.85,.25,1.1)] group-aria-expanded:translate-y-0 group-aria-expanded:rotate-[135deg]"
                  />
                </svg>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 p-2 md:hidden">
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate("home");
                    setMobileOpen(false);
                  }}
                  className={cn(
                    "rounded-lg px-3 py-2 text-left text-sm font-medium transition",
                    activePage === "home"
                      ? "bg-[#628141]/25 text-[#8BAE66]"
                      : "text-gray-200 hover:bg-[#1B211A]"
                  )}
                >
                  Home
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate("dashboard");
                    setMobileOpen(false);
                  }}
                  className={cn(
                    "rounded-lg px-3 py-2 text-left text-sm font-medium transition",
                    activePage === "dashboard"
                      ? "bg-[#628141]/25 text-[#8BAE66]"
                      : "text-gray-200 hover:bg-[#1B211A]"
                  )}
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate("hardware");
                    setMobileOpen(false);
                  }}
                  className={cn(
                    "rounded-lg px-3 py-2 text-left text-sm font-medium transition",
                    activePage === "hardware"
                      ? "bg-[#628141]/25 text-[#8BAE66]"
                      : "text-gray-200 hover:bg-[#1B211A]"
                  )}
                >
                  Hardware
                </button>

                <div className="my-1 border-t border-[#2F392D] pt-2">
                  <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    Features
                  </p>
                  {FEATURE_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleFeatureSelect(item.action)}
                        className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition hover:bg-[#1B211A]"
                      >
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#8BAE66]" />
                        <div>
                          <div className="text-xs font-semibold text-white">
                            {item.title}
                          </div>
                          <p className="text-[11px] text-gray-400">
                            {item.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </PopoverContent>
          </Popover>

          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => onNavigate("home")}
            className="text-left text-2xl font-bold tracking-tight text-[#8BAE66] transition hover:opacity-90"
          >
            GrainGuard
          </button>

          {/* Desktop Navigation Menu */}
          <NavigationMenu className="ml-4 hidden md:flex">
            <NavigationMenuList>
              <NavigationMenuItem>
                <NavigationMenuLink asChild>
                  <button
                    type="button"
                    onClick={() => onNavigate("home")}
                    className={cn(
                      navigationMenuTriggerStyle(),
                      activePage === "home" && "text-[#8BAE66]"
                    )}
                  >
                    Home
                  </button>
                </NavigationMenuLink>
              </NavigationMenuItem>

              <NavigationMenuItem>
                <NavigationMenuLink asChild>
                  <button
                    type="button"
                    onClick={() => onNavigate("dashboard")}
                    className={cn(
                      navigationMenuTriggerStyle(),
                      activePage === "dashboard" && "text-[#8BAE66]"
                    )}
                  >
                    Dashboard
                  </button>
                </NavigationMenuLink>
              </NavigationMenuItem>

              <NavigationMenuItem>
                <NavigationMenuLink asChild>
                  <button
                    type="button"
                    onClick={() => onNavigate("hardware")}
                    className={cn(
                      navigationMenuTriggerStyle(),
                      activePage === "hardware" && "text-[#8BAE66]"
                    )}
                  >
                    Hardware
                  </button>
                </NavigationMenuLink>
              </NavigationMenuItem>

              <NavigationMenuItem>
                <NavigationMenuTrigger>Features</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <ul className="grid w-[340px] gap-1.5 p-2.5">
                    {FEATURE_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <li key={item.id}>
                          <NavigationMenuLink asChild>
                            <button
                              type="button"
                              onClick={() => handleFeatureSelect(item.action)}
                              className="flex w-full items-start gap-3 rounded-lg p-2.5 text-left transition hover:bg-[#1B211A] focus:outline-none"
                            >
                              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#2F392D] bg-[#161B15] text-[#8BAE66]">
                                <Icon className="h-4 w-4" />
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-white">
                                  {item.title}
                                </div>
                                <p className="mt-0.5 text-xs leading-snug text-gray-400">
                                  {item.description}
                                </p>
                              </div>
                            </button>
                          </NavigationMenuLink>
                        </li>
                      );
                    })}
                  </ul>
                </NavigationMenuContent>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>
        </div>

        {/* Right side: Notifications + Settings */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <Button
            type="button"
            variant={activePage === "notifications" ? "default" : "secondary"}
            size="sm"
            onClick={() => onNavigate("notifications")}
            className="gap-1.5"
          >
            <Bell className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Notifications</span>
            {alertCount > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                  activePage === "notifications"
                    ? "bg-[#1B211A] text-[#EBD5AB]"
                    : "bg-[#628141] text-white"
                )}
              >
                {alertCount}
              </span>
            )}
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenSettings}
            className="gap-1.5"
          >
            <Settings className="h-3.5 w-3.5 text-[#EBD5AB]" />
            <span>Settings</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
