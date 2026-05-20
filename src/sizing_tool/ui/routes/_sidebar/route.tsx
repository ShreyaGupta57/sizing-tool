import SidebarLayout from "@/components/apx/sidebar-layout";
import { createFileRoute, Link, useLocation } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { BarChart3, Brain, Database, User, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

export const Route = createFileRoute("/_sidebar")({
  component: () => <Layout />,
});

function Layout() {
  const location = useLocation();

  const workloadItems = [
    {
      to: "/etl",
      label: "ETL",
      icon: <Workflow size={16} />,
      match: (path: string) => path === "/etl",
    },
    {
      to: "/sql-analytics",
      label: "SQL Analytics",
      icon: <Database size={16} />,
      match: (path: string) => path === "/sql-analytics",
    },
    {
      to: "/bi",
      label: "BI",
      icon: <BarChart3 size={16} />,
      match: (path: string) => path === "/bi",
    },
    {
      to: "/ai-ml",
      label: "AI / ML",
      icon: <Brain size={16} />,
      match: (path: string) => path === "/ai-ml",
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
        <SidebarGroupLabel>Workloads</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>{workloadItems.map(renderItem)}</SidebarMenu>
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
