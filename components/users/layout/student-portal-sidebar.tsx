"use client";

import { UserRound } from "lucide-react";
import SidebarShell, { type SidebarGroup } from "@/components/users/layout/sidebar-shell";

type SidebarProps = { isOpen: boolean; onClose: () => void };

const groups: SidebarGroup[] = [
  {
    label: "Student Portal",
    items: [
      { label: "My Student Profile", href: "/my-profile", icon: UserRound },
    ],
  },
];

export default function StudentPortalSidebar({ isOpen, onClose }: SidebarProps) {
  return <SidebarShell isOpen={isOpen} onClose={onClose} groups={groups} />;
}
