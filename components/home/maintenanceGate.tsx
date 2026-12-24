import { PossibleUserType } from "@/db/dbreq";
import React from "react";
import { hasPermission } from "@/db/permissions";
import MaintenancePage from "./maintenancePage";

export const MAINTENANCE_PERMISSIONS = [
  "admin",
  "media_admin",
  "e5media",
  "media_view",
];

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

  if (!selfUser || !hasPermission(selfUser, MAINTENANCE_PERMISSIONS))
    return <MaintenancePage selfUser={selfUser} />;

  return children;
};

export default MaintenanceGate;
