import { PossibleUserType } from "@/db/dbreq";
import React from "react";
import { hasPermission } from "@/db/permissions";
import MaintenancePage from "./maintenancePage";

const MAINTENANCE_PERMISSIONS = [
  "admin",
  "media_admin",
  "e5media",
  "media_view",
];

const MAINTENANCE_PERIOD_START_ISO = process.env.MAINTENANCE_PERIOD_START_ISO;
const MAINTENANCE_PERIOD_END_ISO = process.env.MAINTENANCE_PERIOD_END_ISO;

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

  const now = new Date();
  const isPeriodActive =
    MAINTENANCE_PERIOD_START_ISO && MAINTENANCE_PERIOD_END_ISO
      ? now >= new Date(MAINTENANCE_PERIOD_START_ISO) &&
        now <= new Date(MAINTENANCE_PERIOD_END_ISO)
      : true;

  if (
    (!selfUser || !hasPermission(selfUser, MAINTENANCE_PERMISSIONS)) &&
    isPeriodActive
  )
    return <MaintenancePage selfUser={selfUser} />;

  return children;
};

export default MaintenanceGate;
