"use client";

import { HomeWorkspacePanelPreview } from "@/components/home-workspace-panel";

export function WelcomeWorkspaceCaptureScreen() {
  return (
    <div className="welcome-screen flex min-h-dvh items-start justify-center p-6">
      <div
        id="welcome-workspace-capture-root"
        className="welcome-workspace-capture bento-home welcome-home-mirror w-full max-w-[47.5rem]"
      >
        <HomeWorkspacePanelPreview />
      </div>
    </div>
  );
}