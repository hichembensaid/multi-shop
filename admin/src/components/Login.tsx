import { useState } from 'react';
import { ArrowRight, ClipboardList, Eye, EyeOff, FileText, LockKeyhole, PackageOpen, ShieldCheck, UserRound } from 'lucide-react';
import { login, type AdminUser } from '../api';
import { messageOf } from '../utils';

const highlights = [
  { icon: PackageOpen, title: 'Catalogue', text: 'Produits, catégories et stocks au même endroit.' },
  { icon: ClipboardList, title: 'Commandes', text: 'Suivez chaque commande, de la réception à la livraison.' },
  { icon: FileText, title: 'Contenus', text: 'Blog, pages et paramètres du site.' },
];

export default function Login({ onLogin }: { onLogin: (user: AdminUser) => void }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      onLogin(await login(identifier, password));
    } catch (loginError) {
      setError(messageOf(loginError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-story" aria-label="Présentation de HbsPanel">
        <div className="brand brand-light">
          <span className="brand-mark" aria-hidden="true">H</span>
          <span><strong>Hbs<span className="brand-accent">Panel</span></strong><small>Console d’administration</small></span>
        </div>
        <div className="story-content">
          <span className="story-kicker">Espace réservé</span>
          <h1>Pilotez votre boutique, <em>simplement.</em></h1>
          <p>Un tableau de bord clair pour gérer votre catalogue, vos commandes et vos contenus.</p>
          <ul className="story-features">
            {highlights.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <span className="story-feature-icon" aria-hidden="true"><Icon size={18} /></span>
                <span><strong>{title}</strong><small>{text}</small></span>
              </li>
            ))}
          </ul>
        </div>
        <div className="story-foot"><span>Propulsé par Strapi</span><span>© HbsPanel</span></div>
      </section>
      <section className="login-form-side">
        <form className="login-form" onSubmit={submit}>
          <div className="login-lock"><ShieldCheck size={22} /></div>
          <p className="eyebrow">Accès réservé</p>
          <h2>Connexion</h2>
          <p className="login-intro">Connectez-vous avec votre compte d’administration Strapi.</p>
          <label htmlFor="identifier">E-mail ou identifiant</label>
          <div className="input-wrap">
            <UserRound className="input-icon" size={18} aria-hidden="true" />
            <input id="identifier" autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="nom@boutique.fr" />
          </div>
          <div className="password-label"><label htmlFor="password">Mot de passe</label></div>
          <div className="input-wrap">
            <LockKeyhole className="input-icon" size={18} aria-hidden="true" />
            <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Votre mot de passe" />
            <button
              type="button"
              className="input-toggle"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="primary-button login-submit" disabled={loading}>
            {loading ? <>Connexion…</> : <>Se connecter <ArrowRight size={18} /></>}
          </button>
          <div className="login-security"><LockKeyhole size={14} /> Connexion sécurisée par Strapi</div>
        </form>
      </section>
    </main>
  );
}
