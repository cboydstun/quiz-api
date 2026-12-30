"use client";

import { AdminSidebar, type AdminTab } from "@/components/ds";
import { BLOG_ROLES, USER_ADMIN_ROLES, type User } from "@/types";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  user: User;
}

/**
 * Positions the design system's control sidebar. The role rule lives here so
 * `USER_ADMIN_ROLES` stays the single source of truth for it.
 */
export default function Sidebar({
  activeTab,
  setActiveTab,
  user,
}: SidebarProps) {
  // Sticky, not fixed: it ends with the page, where a fixed one covered the
  // footer. Below `lg` it is an ordinary block above the panel.
  return (
    <div className="border-b border-line-hairline lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:w-[264px] lg:shrink-0 lg:overflow-y-auto lg:border-b-0">
      <AdminSidebar
        activeTab={activeTab as AdminTab}
        onTabChange={setActiveTab}
        username={user.username}
        role={user.role}
        canManageUsers={USER_ADMIN_ROLES.includes(user.role)}
        canManagePosts={BLOG_ROLES.includes(user.role)}
      />
    </div>
  );
}
