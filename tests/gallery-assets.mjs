// Exercise the image viewer and the public-build exclusion even on CI, where
// the local catalog photos aren't supplied. Never write fixtures to the site.
export function galleryAssets(site, assets) {
  const media = { ...assets };
  for (const catalog of [site.ladder, site.nordic]) {
    for (const item of catalog?.products ?? []) {
      if (item.photo) media[item.photo] ??= assets['nordic.room.webp'];
    }
  }
  return media;
}
