import { Suspense } from "react";

import { InstanceBrandScope } from "@/components/shared/instance-brand";
import { GraphicalEditorRoot } from "@/graphical/editor-root";

import { AuthLayoutContent } from "./auth-layout-content";

// Session and referral state must resolve before the auth flow can render.
export const instant = false;

const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <Suspense fallback={null}>
      {/* The Graphical editor, in development only (graphical/editor-root.tsx). */}
      <GraphicalEditorRoot>
        <InstanceBrandScope>
          <AuthLayoutContent>{children}</AuthLayoutContent>
        </InstanceBrandScope>
      </GraphicalEditorRoot>
    </Suspense>
  );
};

export default AuthLayout;
