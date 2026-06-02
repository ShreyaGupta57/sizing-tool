import SidebarLayout from "@/components/apx/sidebar-layout";
import { createFileRoute, Link, useLocation } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { Calculator, Layers, User } from "lucide-react";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import type { ReactNode } from "react";

export const Route = createFileRoute("/_sidebar")({
  component: () => <Layout />,
});

function Layout() {
  const location = useLocation();

  const mainItems = [
    {
      to: "/use-cases",
      label: "Use Cases",
      icon: <Layers size={16} />,
      match: (path: string) => path === "/use-cases" || path.startsWith("/use-cases/"),
    },
    {
      to: "/summary",
      label: "Summary",
      icon: <Calculator size={16} />,
      match: (path: string) => path === "/summary",
    },
  ];

  const accountItems = [
    {
      to: "/profile",
      label: "Profile",
      icon: <User size={16} />,
      match: (path: string) => path === "/profile",
    },
  ];

  const renderItem = (item: {
    to: string;
    label: string;
    icon: ReactNode;
    match: (path: string) => boolean;
  }) => (
    <SidebarMenuItem key={item.to}>
      <Link
        to={item.to}
        className={cn(
          "flex items-center gap-2 p-2 rounded-lg",
          item.match(location.pathname)
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        )}
      >
        {item.icon}
        <span>{item.label}</span>
      </Link>
    </SidebarMenuItem>
  );

  return (
    <SidebarLayout>
      <SidebarGroup>
        <SidebarGroupLabel>Sizing</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>{mainItems.map(renderItem)}</SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
      <SidebarGroup>
        <SidebarGroupLabel>Account</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>{accountItems.map(renderItem)}</SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarLayout>
  );
}
