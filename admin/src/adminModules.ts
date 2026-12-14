import type { ComponentType } from 'react';
import { LayoutDashboard, PackageOpen, Shapes, ClipboardList, Newspaper, Tags, FileText, Mail, House, Search, Settings as SettingsIcon } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Categories from './pages/Categories';
import Orders from './pages/Orders';
import Blogs from './pages/Blogs';
import BlogCategories from './pages/BlogCategories';
import Pages from './pages/Pages';
import SettingsPage from './pages/Settings';
import SeoPage from './pages/Seo';
import Messages from './pages/Messages';
import HomePage from './pages/Home';

export type AdminModuleKey = 'overview' | 'products' | 'categories' | 'orders' | 'messages' | 'blogs' | 'blog-categories' | 'pages' | 'home' | 'seo' | 'settings';

export type AdminModule = {
  key: AdminModuleKey;
  path: '/' | '/products' | '/categories' | '/orders' | '/messages' | '/blogs' | '/blog-categories' | '/pages' | '/home' | '/seo' | '/settings';
  label: string;
  icon: typeof LayoutDashboard;
  Component: ComponentType;
};

export const adminModules: AdminModule[] = [
  { key: 'overview', path: '/', label: 'Vue d’ensemble', icon: LayoutDashboard, Component: Dashboard },
  { key: 'products', path: '/products', label: 'Produits', icon: PackageOpen, Component: Products },
  { key: 'categories', path: '/categories', label: 'Catégories', icon: Shapes, Component: Categories },
  { key: 'orders', path: '/orders', label: 'Commandes', icon: ClipboardList, Component: Orders },
  { key: 'messages', path: '/messages', label: 'Messages', icon: Mail, Component: Messages },
  { key: 'blogs', path: '/blogs', label: 'Blog', icon: Newspaper, Component: Blogs },
  { key: 'blog-categories', path: '/blog-categories', label: 'Catégories blog', icon: Tags, Component: BlogCategories },
  { key: 'pages', path: '/pages', label: 'Pages', icon: FileText, Component: Pages },
  { key: 'home', path: '/home', label: 'Page d’accueil', icon: House, Component: HomePage },
  { key: 'seo', path: '/seo', label: 'Référencement', icon: Search, Component: SeoPage },
  { key: 'settings', path: '/settings', label: 'Paramètres', icon: SettingsIcon, Component: SettingsPage },
];

export function getAdminModule(pathname: string): AdminModule {
  return adminModules.find((module) => module.path !== '/' && pathname.startsWith(module.path))
    ?? adminModules[0];
}