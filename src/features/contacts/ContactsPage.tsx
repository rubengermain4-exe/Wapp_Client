import { useMemo, useState } from 'react';
import { Search, UserRound, UsersRound, Phone } from 'lucide-react';
import PageHeading from '../../components/PageHeading';
import Avatar from '../../components/Avatar';
import { useConnectionSnapshot, useContactsSnapshot } from '../../services/connectionClient';

export default function ContactsPage() {
  const contacts = useContactsSnapshot();
  const connection = useConnectionSnapshot();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const filteredContacts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return contacts.filter((contact) => !normalized || contact.name.toLocaleLowerCase().includes(normalized) || contact.phone.includes(normalized));
  }, [contacts, query]);
  const selected = contacts.find((contact) => contact.id === selectedId) ?? filteredContacts[0];
  const connected = connection.status === 'connected';

  return <main className="section-page contacts-page">
    <PageHeading eyebrow="CARNET D’ADRESSES" title="Contacts" description="Contacts transmis par votre session WhatsApp locale." icon={UserRound} action={<span className="local-only-pill">{contacts.length} contact{contacts.length > 1 ? 's' : ''}</span>}/>
    <div className="section-toolbar">
      <label className="search page-search"><Search size={17}/><input aria-label="Rechercher un contact" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un nom ou un numéro…"/></label>
      <span className="toolbar-hint"><UsersRound size={15}/> {connected ? 'Synchronisation via WhatsApp' : 'Connectez WhatsApp pour recevoir les contacts'}</span>
    </div>
    <div className="contact-layout">
      <section className="contact-list" aria-label="Liste des contacts">
        {filteredContacts.length ? filteredContacts.map((contact) => <button className={`contact-row${selected?.id === contact.id ? ' selected' : ''}`} key={contact.id} onClick={() => setSelectedId(contact.id)}>
          <Avatar name={contact.name} src={contact.avatarUrl}/><span className="contact-row-copy"><strong>{contact.name}</strong><small>{contact.phone || 'Identifiant WhatsApp'}</small></span>
        </button>) : <div className="empty-state" role="status"><UserRound size={24}/><strong>{contacts.length ? 'Aucun résultat' : connected ? 'En attente des contacts' : 'WhatsApp non connecté'}</strong><span>{contacts.length ? 'Essayez un autre nom ou numéro.' : connected ? 'Les contacts apparaîtront ici lorsque WhatsApp les transmettra au backend.' : 'Associez votre compte depuis la page Connexion.'}</span></div>}
      </section>
      {selected ? <section className="contact-detail">
        <Avatar name={selected.name} src={selected.avatarUrl}/><h2>{selected.name}</h2><div className="availability"><i/> Contact WhatsApp</div>
        <div className="contact-info"><div><Phone size={16}/><span><small>NUMÉRO</small><strong>{selected.phone || 'Non communiqué par WhatsApp'}</strong></span></div></div>
        <p className="privacy-note">Les informations affichées proviennent des données de contact reçues par votre session locale.</p>
      </section> : <section className="contact-detail empty-detail"><UserRound size={30}/><strong>Aucun contact sélectionné</strong><p>Sélectionnez un contact pour afficher ses informations.</p></section>}
    </div>
  </main>;
}
