"use client";
import { PossibleUserType } from "@/db/dbreq";
import Login from "../LoginForm";
import { hasPermission } from "@/db/permissions";
import { LogoutButton } from "../LogOut";
import { MAINTENANCE_PERMISSIONS } from "./maintenanceGate";

const MaintenancePage = ({ selfUser }: { selfUser: PossibleUserType }) => {
  if (selfUser && !hasPermission(selfUser, MAINTENANCE_PERMISSIONS)) {
    return (
      <div className="fixed left-0 top-0 z-0 flex h-full w-full flex-col justify-center bg-background/90 px-5">
        <h1 className="mb-2 text-center text-3xl font-semibold text-foreground">
          Szia {selfUser.name}! Az oldal karbantartás alatt van. Kérjük nézz
          vissza később!
        </h1>
        <LogoutButton />
      </div>
    );
  }

  return (
    <div className="fixed left-0 top-0 z-0 flex h-full w-full flex-col justify-center bg-background/90 px-5">
      <h1 className="mb-2 text-center text-3xl font-semibold text-foreground">
        Az oldal karbantartás alatt van. Kérjük nézz vissza később!
      </h1>
      <Login />
    </div>
  );
};

export default MaintenancePage;
