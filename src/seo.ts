export function breadcrumb(path: string, name: string, site: URL) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '해거름', item: site.href },
      { '@type': 'ListItem', position: 2, name, item: new URL(path, site).href },
    ],
  };
}
