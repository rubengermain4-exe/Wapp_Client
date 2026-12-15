import { Search, UserRound, UsersRound } from 'lucide-react';
import PageHeading from '../../components/PageHeading';

export default function ContactsPage() {
  return <main className="section-page contacts-page">
    <PageHeading eyebrow="CARNET D’ADRESSES" title="Contacts" description="Les contacts WhatsApp ne sont pas encore disponibles dans cette version." icon={UserRound} action={<span className="local-only-pill">En attente d’intégration</span>}/>
    <div className="section-toolbar"><label className="search page-search unavailable-search"><Search size={17}/><input aria-label="Recherche de contacts indisponible" disabled placeholder="Recherche indisponible"/></label><span className="toolbar-hint"><UsersRound size={15}/> Le carnet d’adresses n’est pas synchronisé</span></div>
    <div className="contact-layout"><section className="contact-list" aria-label="Liste des contacts"><div className="empty-state" role="status"><UserRound size={24}/><strong>Contacts indisponibles</strong><span>La synchronisation des contacts n’est pas intégrée.</span></div></section><section className="contact-detail empty-detail"><UserRound size={30}/><strong>Aucune fiche disponible</strong><p>Les informations d’un contact réel apparaîtront ici lorsqu’une source sera intégrée.</p></section></div>
  </main>;
}
