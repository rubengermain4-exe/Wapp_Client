import { Link } from 'react-router-dom';
import { ArrowRight, MessageSquare, Search, UsersRound } from 'lucide-react';
import PageHeading from '../../components/PageHeading';

export default function GroupsPage() {
  return (
    <main className="section-page">
      <PageHeading
        eyebrow="ESPACES COLLECTIFS"
        title="Groupes"
        description="Les groupes WhatsApp et leurs membres ne sont pas encore disponibles dans cette version."
        icon={UsersRound}
        action={<span className="local-only-pill">En attente d’intégration</span>}
      />

      <div className="section-toolbar">
        <label className="search page-search">
          <Search size={16} />
          <input
            aria-label="Recherche de groupes indisponible"
            disabled
            placeholder="Recherche indisponible"
          />
        </label>
        <span className="toolbar-hint">Aucun groupe WhatsApp n’est chargé</span>
      </div>

      <section className="placeholder-panel">
        <header className="placeholder-panel-header">
          <div>
            <span className="detail-kicker">GESTION DES GROUPES</span>
            <h2>Synchronisation non intégrée</h2>
          </div>
          <span className="local-only-pill">Indisponible</span>
        </header>

        <div className="empty-state" role="status">
          <span className="empty-state-icon">
            <UsersRound size={26} />
          </span>
          <strong>Groupes indisponibles</strong>
          <span>
            La gestion dédiée des groupes, fiches de membres et rôles n’est pas
            encore intégrée. Les échanges de groupe reçus restent accessibles
            dans vos discussions.
          </span>
          <Link className="secondary-button" to="/" style={{ marginTop: 8 }}>
            <MessageSquare size={15} />
            Voir les conversations
            <ArrowRight size={14} />
          </Link>
        </div>

        <footer className="placeholder-panel-footer">
          <UsersRound size={14} />
          Aucune donnée de groupe fictive n’est affichée.
        </footer>
      </section>
    </main>
  );
}
