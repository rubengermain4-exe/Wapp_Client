import { Search, UsersRound } from 'lucide-react';
import PageHeading from '../../components/PageHeading';

export default function GroupsPage() {
  return <main className="section-page">
    <PageHeading eyebrow="ESPACES COLLECTIFS" title="Groupes" description="Les groupes WhatsApp et leurs membres ne sont pas encore disponibles dans cette version." icon={UsersRound} action={<span className="local-only-pill">En attente d’intégration</span>}/>
    <div className="section-toolbar"><label className="search page-search unavailable-search"><Search size={17}/><input aria-label="Recherche de groupes indisponible" disabled placeholder="Recherche indisponible"/></label><span className="toolbar-hint">Aucun groupe WhatsApp n’est chargé</span></div>
    <div className="group-grid"><div className="empty-state group-empty-state" role="status"><UsersRound size={24}/><strong>Groupes indisponibles</strong><span>La synchronisation des groupes et de leurs membres n’est pas intégrée.</span></div></div>
    <section className="group-detail group-detail-unavailable"><strong>Informations du groupe indisponibles</strong><p>Aucune fiche, liste de membres ou rôle n’est disponible.</p></section>
  </main>;
}
