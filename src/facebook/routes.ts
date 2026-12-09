const facebookViews = ['discovery', 'videos', 'reels', 'posts', 'favorites', 'history', 'paste'] as const;
export type FacebookView = typeof facebookViews[number];

export function readFacebookView(path: string): FacebookView | undefined {
  if (path === 'facebook') return 'discovery';
  return facebookViews.find((view) => path === `facebook/${view}`);
}

export function facebookHref(view: FacebookView) {
  return view === 'discovery' ? '#facebook' : `#facebook/${view}`;
}
