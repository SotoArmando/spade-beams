/** Escuela: Rutinas. */
export const APP_ROUTES = ["game", "editor", "lab", "melody", "sprites", "shots", "trails", "symbols"] as const;
export type AppRoute = (typeof APP_ROUTES)[number];

export function getRoute(): AppRoute {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/editor") {
    return "editor";
  }
  if (path === "/lab") {
    return "lab";
  }
  if (path === "/melody") {
    return "melody";
  }
  if (path === "/sprites") {
    return "sprites";
  }
  if (path === "/shots") {
    return "shots";
  }
  if (path === "/trails") {
    return "trails";
  }
  if (path === "/simbolos") {
    return "symbols";
  }
  return "game";
}

export function routeUrl(route: AppRoute): string {
  if (route === "editor") {
    return "/editor";
  }
  if (route === "lab") {
    return "/lab";
  }
  if (route === "melody") {
    return "/melody";
  }
  if (route === "sprites") {
    return "/sprites";
  }
  if (route === "shots") {
    return "/shots";
  }
  if (route === "trails") {
    return "/trails";
  }
  if (route === "symbols") {
    return "/simbolos";
  }
  return "/";
}

export function navigate(route: AppRoute): void {
  const url = routeUrl(route);
  if (getRoute() === route) {
    return;
  }
  window.history.pushState({ route }, "", url);
  window.dispatchEvent(new Event("app:route"));
}

export function bindRouteClicks(root: ParentNode): void {
  root.addEventListener("click", (event) => {
    const link = (event.target as HTMLElement | null)?.closest("a[data-route]");
    if (!link) {
      return;
    }
    const route = link.getAttribute("data-route");
    if (!isAppRoute(route)) {
      return;
    }
    event.preventDefault();
    navigate(route);
  });
}

function isAppRoute(value: string | null): value is AppRoute {
  return APP_ROUTES.some((route) => route === value);
}

