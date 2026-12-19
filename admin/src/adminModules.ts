import type { ComponentType } from 'react';
import { LayoutDashboard, CalendarDays, PackageOpen, Shapes, ClipboardList, Newspaper, Tags, FileText, Menu, PanelTop, Mail, House, Images, Search, Store, Users as Users2, Settings as SettingsIcon } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Categories from './pages/Categories';
import Orders from './pages/Orders';
import Blogs from './pages/Blogs';
import BlogCategories from './pages/BlogCategories';
import Pages from './pages/Pages';
import Navigation from './pages/Navigation';
import LayoutPage from './pages/Layout';
import SettingsPage from './pages/Settings';
import SeoPage from './pages/Seo';
import Messages from './pages/Messages';
import Bookings from './pages/Bookings';
import HomePage from './pages/Home';
import Shops from './pages/Shops';
import Users from './pages/Users';
import MediaPage from './pages/Media';

export type AdminModuleKey = 'shops' | 'users' | 'overview' | 'products' | 'categories' | 'orders' | 'messages' | 'bookings' | 'blogs' | 'blog-categories' | 'pages' | 'navigation' | 'layout' | 'home' | 'media' | 'seo' | 'settings';

export type AdminGroupKey = 'general' | 'catalog' | 'sales' | 'content' | 'config' | 'admin';

export const adminGroups: { key: AdminGroupKey; label: string }[] = [
  { key: 'general', label: 'Général' },
  { key: 'catalog', label: 'Catalogue' },
  { key: 'sales', label: 'Ventes' },
  { key: 'content', label: 'Contenu' },
  { key: 'config', label: 'Configuration' },
  { key: 'admin', label: 'Administration' },
];

export type AdminModule = {
  key: AdminModuleKey;
  adminOnly?: boolean;
  group: AdminGroupKey;
  path: '/shops' | '/users' | '/' | '/products' | '/categories' | '/orders' | '/messages' | '/bookings' | '/blogs' | '/blog-categories' | '/pages' | '/navigation' | '/layout' | '/home' | '/media' | '/seo' | '/settings';
  label: string;
  icon: typeof LayoutDashboard;
  Component: ComponentType;
};

export const adminModules: AdminModule[] = [
  { key: 'overview', group: 'general', path: '/', label: 'Vue d’ensemble', icon: LayoutDashboard, Component: Dashboard },
  { key: 'products', group: 'catalog', path: '/products', label: 'Produits', icon: PackageOpen, Component: Products },
  { key: 'categories', group: 'catalog', path: '/categories', label: 'Catégories', icon: Shapes, Component: Categories },
  { key: 'orders', group: 'sales', path: '/orders', label: 'Commandes', icon: ClipboardList, Component: Orders },
  { key: 'messages', group: 'sales', path: '/messages', label: 'Messages', icon: Mail, Component: Messages },
  { key: 'bookings', group: 'sales', path: '/bookings', label: 'Réservations', icon: CalendarDays, Component: Bookings },
  { key: 'blogs', group: 'content', path: '/blogs', label: 'Blog', icon: Newspaper, Component: Blogs },
  { key: 'blog-categories', group: 'content', path: '/blog-categories', label: 'Catégories blog', icon: Tags, Component: BlogCategories },
  { key: 'pages', group: 'content', path: '/pages', label: 'Pages', icon: FileText, Component: Pages },
  { key: 'navigation', group: 'content', path: '/navigation', label: 'Navigation', icon: Menu, Component: Navigation },
  { key: 'layout', group: 'content', path: '/layout', label: 'Mise en page', icon: PanelTop, Component: LayoutPage },
  { key: 'home', group: 'content', path: '/home', label: 'Page d’accueil', icon: House, Component: HomePage },
  { key: 'media', group: 'content', path: '/media', label: 'Médiathèque', icon: Images, Component: MediaPage },
  { key: 'seo', group: 'config', path: '/seo', label: 'Référencement', icon: Search, Component: SeoPage },
  { key: 'settings', group: 'config', path: '/settings', label: 'Paramètres', icon: SettingsIcon, Component: SettingsPage },
];

adminModules.push(
  { key: 'shops', group: 'admin', path: '/shops', label: 'Boutiques', icon: Store, Component: Shops, adminOnly: true },
  { key: 'users', group: 'admin', path: '/users', label: 'Utilisateurs', icon: Users2, Component: Users, adminOnly: true },
);

export function getAdminModule(pathname: string): AdminModule {
  return adminModules.find((module) => module.path !== '/' && pathname.startsWith(module.path))
    ?? adminModules[0];
}