import { useSyncExternalStore } from 'react';
import { tiktokEnabled } from './tiktok-data';
import { collections } from './catalog';
import type { Collection } from './catalog';
import { categories } from './discovery-data';
import type { Category, SortOrder } from './discovery-data';
import { readFacebookView } from './facebook/routes';
import type { FacebookView } from './facebook/routes';

const pages = ['home', 'explore', 'shorts', 'history', 'favorites', 'playlists', 'manual', 'settings', 'feed'] as const;
const tiktokPages = ['tiktok-discovery', 'tiktok-feed', 'tiktok-favorites', 'tiktok-manual'] as const;
export type TikTokPage = typeof tiktokPages[number];
export const isTikTokPage = (page: string): page is TikTokPage => tiktokPages.some((item) => item === page);
export type Page = typeof pages[number] | 'search' | 'watch' | 'facebook' | TikTokPage;
export type Route = { page: Page; category: Category; query: string; order: SortOrder; collection?: Collection; id?: string; facebookView?: FacebookView };

export function readRoute(hash: string): Route {
  const [path, queryString] = hash.slice(1).split('?', 2);
  const params = new URLSearchParams(queryString);
  const category = params.get('category');
  const collection = params.get('collection');
  const order = params.get('order');
  const id = path?.match(/^watch\/([\w-]{11})$/)?.[1];
  const facebookView = readFacebookView(path);
  const page = facebookView ? 'facebook' : id ? 'watch' : path === 'search' ? 'search' :
    isTikTokPage(path) && tiktokEnabled() ? path : pages.find((name) => name === path) ?? 'home';
  return {
    page, id,
    ...(facebookView && { facebookView }),
    collection: collection && Object.hasOwn(collections, collection) ? collection as Collection : undefined,
    category: category && Object.hasOwn(categories, category) ? category as Category : 'All',
    query: page === 'search' ? (params.get('q') ?? '').trim().slice(0, 120) : '',
    order: order === 'date' || order === 'viewCount' ? order : 'relevance',
  };
}

export function browseHref(page: Page, category: Category = 'All', query = '', order: SortOrder = 'relevance', collection?: Collection) {
  const params = new URLSearchParams();
  if (category !== 'All') params.set('category', category);
  if (query) params.set('q', query);
  if (order !== 'relevance') params.set('order', order);
  if (collection) params.set('collection', collection);
  const suffix = params.toString();
  return `#${page}${suffix ? `?${suffix}` : ''}`;
}

export const watchHref = (id: string) => `#watch/${id}`;

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function readHash() {
  return window.location.hash;
}

export function useRoute() {
  return readRoute(useSyncExternalStore(subscribe, readHash));
}
