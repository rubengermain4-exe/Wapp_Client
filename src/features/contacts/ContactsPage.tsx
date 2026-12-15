import { useMemo, useState } from 'react';
import { AtSign, MessageCircle, Phone, Search, UserRound, UsersRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Avatar from '../../components/Avatar';
import PageHeading from '../../components/PageHeading';
import { chatService, demoService } from '../../services';
import type { Contact } from '../../types';

export default function ContactsPage() {
  const contacts = demoService.listContacts();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(contacts[0]?.id);
  const navigate = useNavigate();
  const shown = useMemo(() => contacts.filter((contact) => `${contact.name} ${contact.phone} ${contact.about}`.toLowerCase().includes(query.trim().toLowerCase())), [contacts, query]);
  const selected = contacts.find((contact) => contact.id === selectedId);
  async function startConversation(contact: Contact) {
    const id = await chatService.ensureConversation(contact.id);
    if (!id) return;
    sessionStorage.setItem('wapp-open-conversation', id);
    navigate('/');
  }
  return <main className="section-page contacts-page">
    <PageHeading eyebrow="CARNET D’ADRESSES" title="Contacts" description="Retrouvez vos contacts et consultez leurs fiches dans cet espace local de démonstration." icon={UserRound} action={<span className="demo-pill">{contacts.length} contacts démo</span>}/>
    <div className="section-toolbar"><label className="search page-search"><Search size={17}/><input aria-label="Rechercher un contact" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher par nom ou numéro…"/><kbd>⌘ K</kbd></label><span className="toolbar-hint"><UsersRound size={15}/> Données fictives, stockées localement</span></div>
    <div className="contact-layout"><section className="contact-list" aria-label="Liste des contacts">{shown.map((contact) => <button key={contact.id} className={`contact-row ${contact.id === selectedId ? 'selected' : ''}`} onClick={() => setSelectedId(contact.id)}><Avatar name={contact.name}/><span className="contact-row-copy"><strong>{contact.name}</strong><small>{contact.about}</small></span><i className={`status-dot ${contact.online ? 'is-online' : ''}`} title={contact.online ? 'En ligne (simulation)' : 'Hors ligne (simulation)'}/></button>)}{!shown.length && <div className="empty-state"><Search size={22}/><strong>Aucun contact trouvé</strong><span>Essayez un autre nom ou numéro.</span></div>}</section>
      {selected ? <ContactDetails contact={selected} onMessage={() => startConversation(selected)}/> : <section className="contact-detail empty-detail"><UserRound size={30}/><p>Sélectionnez un contact pour afficher sa fiche.</p></section>}
    </div>
  </main>;
}

function ContactDetails({ contact, onMessage }: { contact: Contact; onMessage(): void }) {
  return <aside className="contact-detail"><span className="detail-kicker">FICHE CONTACT · DÉMO</span><Avatar name={contact.name}/><h2>{contact.name}</h2><span className={`availability ${contact.online ? 'available' : ''}`}><i/>{contact.lastSeen}</span><p className="contact-about">{contact.about}</p><div className="contact-info"><div><Phone size={16}/><span><small>TÉLÉPHONE</small><strong>{contact.phone}</strong></span></div><div><AtSign size={16}/><span><small>COURRIEL DE DÉMO</small><strong>{contact.email}</strong></span></div></div><button className="primary-button full-button" onClick={onMessage}><MessageCircle size={17}/> Ouvrir la conversation</button><p className="privacy-note">Les coordonnées affichées sont des données fictives de démonstration.</p></aside>;
}
