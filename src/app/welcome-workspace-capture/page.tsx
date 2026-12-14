import { notFound } from "next/navigation";
import { WelcomeWorkspaceCaptureScreen } from "@/components/welcome-workspace-capture-screen";

/** Dev-only: headless screenshot source for `public/welcome-workspace*.png`. */
export default function WelcomeWorkspaceCapturePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <WelcomeWorkspaceCaptureScreen />;
}