// Candidate links only. Actual launch capability is established on the target.
// Home Assistant Android TV Remote documentation and community deep-link guide.
export const appLinks = Object.freeze({
  plex: 'plex://',
  netflix: 'netflix://',
  youtube: 'vnd.youtube://',
  'apple-tv': 'https://tv.apple.com',
  'prime-video': 'https://app.primevideo.com',
  'disney-plus': 'https://www.disneyplus.com'
} as const);
export type AppId = keyof typeof appLinks;
export function resolveAppLink(id: unknown): string {
  if (typeof id !== 'string' || !Object.hasOwn(appLinks, id)) {
    throw new Error('Unsupported application ID');
  }
  return appLinks[id as AppId];
}

// Launch links and foreground package names verified on Bedroom TV, 2026-12-11.
// This is a supported catalog, not a claim that every TV has every app installed.
export const applicationCatalog: ReadonlyArray<{ id: AppId; name: string; packageName: string }> = [
  { id: "plex", name: "Plex", packageName: "com.plexapp.android" },
  { id: "netflix", name: "Netflix", packageName: "com.netflix.ninja" },
  { id: "youtube", name: "YouTube", packageName: "com.google.android.youtube.tv" },
  { id: "apple-tv", name: "Apple TV", packageName: "com.apple.atve.androidtv.appletv" },
  { id: "prime-video", name: "Prime Video", packageName: "com.amazon.amazonvideo.livingroom" },
  { id: "disney-plus", name: "Disney+", packageName: "com.disney.disneyplus" }
];
export function appName(packageName: string | undefined): string | undefined {
  return applicationCatalog.find(app => app.packageName === packageName)?.name;
}
