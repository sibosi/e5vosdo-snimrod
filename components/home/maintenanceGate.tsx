import { PossibleUserType } from "@/db/dbreq";
import React from "react";
import { hasPermission } from "@/db/permissions";
import MaintenancePage from "./maintenancePage";

const MaintenanceGate = ({
  selfUser,
  isActive,
  children,
}: {
  selfUser: PossibleUserType;
  isActive: boolean;
  children: React.ReactNode;
}) => {
  if (!isActive) return children;

  if (
    !selfUser ||
    !hasPermission(selfUser, ["admin", "media_admin", "e5media", "media_view"])
  )
    return <MaintenancePage selfUser={selfUser} />;

  return children;
};

export default MaintenanceGate;
