import { useMemo, useState } from 'react';
import { Search, UsersRound, ShieldCheck, CalendarDays, MessageCircle } from 'lucide-react';
import Avatar from '../../components/Avatar';
import PageHeading from '../../components/PageHeading';
import { demoService } from '../../services';

export default function GroupsPage() {
  const groups = demoService.listGroups();
  const contacts = demoService.listContacts();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(groups[0]?.id);
  const shown = useMemo(() => groups.filter((group) => `${group.name} ${group.description}`.toLowerCase().includes(query.trim().toLowerCase())), [groups, query]);
  const selected = groups.find((group) => group.id === selectedId);
  return <main className="section-page">
    <PageHeading eyebrow="VOS ESPACES COLLECTIFS" title="Groupes" description="Explorez les groupes de l’espace démo, leurs informations et leurs membres." icon={UsersRound} action={<span className="demo-pill">{groups.length} groupes démo</span>}/>
    <div className="section-toolbar"><label className="search page-search"><Search size={17}/><input aria-label="Rechercher un groupe" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un groupe…"/></label><span className="toolbar-hint">Groupes et membres entièrement fictifs</span></div>
    <div className="group-grid">{shown.map((group) => <button key={group.id} className={`group-card ${selectedId === group.id ? 'selected' : ''}`} onClick={() => setSelectedId(group.id)}><div className="group-card-top"><span className="group-symbol"><UsersRound size={20}/></span><span className="member-count">{group.members.length} membres</span></div><h2>{group.name}</h2><p>{group.description}</p><div className="group-card-bottom"><span className="avatar-stack">{group.members.slice(0, 4).map((id) => { const member = contacts.find((contact) => contact.id === id); return member ? <Avatar key={id} name={member.name}/> : null; })}</span><span className="group-open">Voir le groupe <MessageCircle size={14}/></span></div></button>)}{!shown.length && <div className="empty-state"><Search size={22}/><strong>Aucun groupe trouvé</strong></div>}</div>
    {selected && <section className="group-detail"><div className="group-detail-heading"><div><span className="detail-kicker">INFORMATIONS DU GROUPE</span><h2>{selected.name}</h2></div><span className="group-badge"><UsersRound size={15}/> {selected.members.length} membres</span></div><p className="group-description">{selected.description}</p><div className="group-meta"><span><CalendarDays size={15}/> Créé le {selected.createdAt}</span><span><ShieldCheck size={15}/> {selected.isAdmin ? 'Rôle démo : administrateur' : 'Rôle démo : membre'}</span></div><h3>Membres <span>{selected.members.length}</span></h3><div className="member-grid">{selected.members.map((id) => { const contact = contacts.find((person) => person.id === id); return contact ? <div className="member-card" key={id}><Avatar name={contact.name}/><span><strong>{contact.name}</strong><small>{contact.online ? 'En ligne (démo)' : 'Membre'}</small></span></div> : null; })}</div><p className="privacy-note">Ces informations servent uniquement à prévisualiser l’interface ; aucun groupe réel n’est connecté.</p></section>}
  </main>;
}
