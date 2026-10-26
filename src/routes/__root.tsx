import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { LocaleDocument } from "@/i18n/LocaleDocument";
import { I18nProvider } from "@/i18n/LocaleProvider";
import { AuthProvider } from "@/context/AuthProvider";
import { PwaProvider } from "@/context/PwaProvider";
import { PwaUiLoader } from "@/components/pwa/PwaUiLoader";
import { PortalStartupBoundary } from "@/components/pwa/PortalStartupBoundary";
import { SurfaceGlow } from "@/components/SurfaceGlow";
import auraUniversityIcon from "@/assets/aura-university-icon.png";
import interLatin from "@/assets/fonts/inter-latin.woff2?url";
import frauncesLatin from "@/assets/fonts/fraunces-latin.woff2?url";
import { startupStyles } from "@/lib/startup-styles";
import { domainRedirectScript } from "@/lib/domain-redirect";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#faf8f4" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Aura Academy" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { title: "Aura Academy — A new kind of language school" },
      {
        name: "description",
        content:
          "Live, camera-on language courses taught by multiple expert teachers. 2–4 month intensives with classmates from around the world.",
      },
      { name: "author", content: "Aura Academy" },
      { property: "og:title", content: "Aura Academy — A new kind of language school" },
      {
        property: "og:description",
        content:
          "Live, camera-on language courses taught by multiple expert teachers. 2–4 month intensives with classmates from around the world.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "Aura Academy — A new kind of language school" },
      {
        name: "twitter:description",
        content:
          "Live, camera-on language courses taught by multiple expert teachers. 2–4 month intensives with classmates from around the world.",
      },
      {
        property: "og:image",
        content:
          "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/61847c1a-460c-480e-adf3-47ec6ef67b63",
      },
      {
        name: "twitter:image",
        content:
          "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/61847c1a-460c-480e-adf3-47ec6ef67b63",
      },
    ],
    links: [
      {
        rel: "preload",
        href: interLatin,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: frauncesLatin,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "icon",
        type: "image/png",
        href: auraUniversityIcon,
      },
      {
        rel: "apple-touch-icon",
        href: "/pwa/apple-touch-icon.png",
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <head>
        <script dangerouslySetInnerHTML={{ __html: domainRedirectScript }} />
        <style>{startupStyles}</style>
        {/* HeadContent hoists stylesheets ahead of inline scripts; keep this link in place. */}
        <link rel="stylesheet" href={appCss} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <I18nProvider>
      <AuthProvider>
        <PwaProvider>
          <LocaleDocument />
          <PortalStartupBoundary>
            <Outlet />
          </PortalStartupBoundary>
          <PwaUiLoader />
          <Toaster />
          <SurfaceGlow />
        </PwaProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
