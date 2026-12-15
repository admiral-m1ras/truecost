"use client";

/**
 * The app reads sessionStorage and the browser's File and canvas APIs, so it is rendered only in the
 * browser (ssr: false must live in a Client Component). The skeleton is the prerendered first paint.
 */
import dynamic from "next/dynamic";
import { AppSkeleton } from "./ui";

const TrueCostApp = dynamic(() => import("./TrueCostApp"), {
  ssr: false,
  loading: () => <AppSkeleton />,
});

export function AppLoader() {
  return <TrueCostApp />;
}
