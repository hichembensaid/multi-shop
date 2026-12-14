import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Login from './components/Login';
import { adminModules, getAdminModule, type AdminModuleKey } from './adminModules';
import {
  ChevronDown,
  CircleHelp,
  DoorOpen,
  Menu,
} from 'lucide-react';
import {
  getCurrentUser,
  logout,
  type AdminUser,
} from './api';


function App() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const view = getAdminModule(location.pathname).key as AdminModuleKey;

  useEffect(() => {
    getCurrentUser()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setAuthReady(true));
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [mobileMenuOpen]);

  async function signOut() {
    await logout();
    setUser(null);
    navigate('/');
  }

  if (!authReady) return <div className="boot-screen">Ouverture de HbsPanel…</div>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Aller au contenu</a>
      {mobileMenuOpen && (
        <button
          className="mobile-backdrop"
          aria-label="Fermer le menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <aside id="main-sidebar" className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`} aria-label="Menu principal">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); navigate('/'); setMobileMenuOpen(false); }}>
          <span className="brand-mark" aria-hidden="true">H</span>
          <span><strong>Hbs<span className="brand-accent">Panel</span></strong><small>Console d’administration</small></span>
        </a>
        <div className="nav-caption">Espace boutique</div>
        <nav className="side-nav" aria-label="Navigation principale">
          {adminModules.map(({ key, path, label, icon: Icon }) => (
            <button
              key={key}
              className={`nav-item ${view === key ? 'nav-item-active' : ''}`}
              aria-current={view === key ? 'page' : undefined}
              onClick={() => {
                navigate(path);
                setMobileMenuOpen(false);
              }}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {key === 'orders' && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-panel">
            <div className="help-icon"><CircleHelp size={17} /></div>
            <strong>Besoin d’aide ?</strong>
            <span>Retrouvez les repères de gestion de la boutique.</span>
            <button onClick={() => window.open(`${import.meta.env.VITE_API_URL || 'http://localhost:1337'}/admin`, '_blank', 'noopener')}>
              Ouvrir Strapi
            </button>
          </div>
          <div className="profile">
            <div className="avatar">{user.username.slice(0, 1).toUpperCase()}</div>
            <div className="profile-copy">
              <strong>{user.username}</strong>
              <span>Administration</span>
            </div>
            <button className="icon-button signout" onClick={signOut} aria-label="Se déconnecter" title="Se déconnecter">
              <DoorOpen size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main id="main-content" className="main-area" tabIndex={-1}>
        <header className="topbar">
          <button className="icon-button mobile-menu-button" onClick={() => setMobileMenuOpen(true)} aria-label="Ouvrir le menu" aria-expanded={mobileMenuOpen} aria-controls="main-sidebar">
            <Menu size={20} />
          </button>
          <div className="crumb"><span>HbsPanel</span><span className="crumb-slash">/</span><strong>{viewLabel(view)}</strong></div>
          <div className="topbar-right">
            <span className="connection"><i /> API connectée</span>
            <button className="user-chip"             onClick={signOut} title="Se déconnecter" aria-label="Se déconnecter">
              <span className="avatar avatar-small">{user.username.slice(0, 1).toUpperCase()}</span>
              <ChevronDown size={15} />
            </button>
          </div>
        </header>
        <Routes>
          {adminModules.map(({ key, path, Component }) => (
            <Route key={key} path={path} element={<Component />} />
          ))}
          <Route path="*" element={<DashboardRedirect />} />
        </Routes>
      </main>
    </div>
  );
}

function DashboardRedirect() {
  return <Navigate to="/" replace />;
}

function viewLabel(view: AdminModuleKey) {
  return getAdminModule(view === 'overview' ? '/' : `/${view}`).label;
}

export default App;
