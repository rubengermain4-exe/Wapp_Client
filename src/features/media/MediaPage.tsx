import { useMemo, useState } from 'react';
import { AudioLines, FileText, Images, Image as ImageIcon, Play, Search, Video } from 'lucide-react';
import Modal from '../../components/Modal';
import PageHeading from '../../components/PageHeading';
import { demoService } from '../../services';
import type { MediaItem, MediaKind } from '../../types';

const filters: Array<{ id: 'all' | MediaKind; label: string }> = [{ id: 'all', label: 'Tout' }, { id: 'image', label: 'Images' }, { id: 'video', label: 'Vidéos' }, { id: 'document', label: 'Documents' }, { id: 'audio', label: 'Audio' }];
const labels: Record<MediaKind, string> = { image: 'Image', video: 'Vidéo', document: 'Document', audio: 'Audio' };
const icons = { image: ImageIcon, video: Video, document: FileText, audio: AudioLines };
export default function MediaPage() {
  const items = demoService.listMedia();
  const [filter, setFilter] = useState<'all' | MediaKind>('all');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<MediaItem>();
  const shown = useMemo(() => items.filter((item) => (filter === 'all' || item.kind === filter) && `${item.name} ${item.description}`.toLowerCase().includes(query.trim().toLowerCase())), [items, filter, query]);
  const counts = (kind: MediaKind) => items.filter((item) => item.kind === kind).length;
  return <main className="section-page">
    <PageHeading eyebrow="CONTENUS PARTAGÉS" title="Médiathèque" description="Parcourez des exemples de photos et des fiches illustratives pour les autres types de médias." icon={Images} action={<span className="demo-pill">{items.length} éléments démo</span>}/>
    <div className="media-summary">{filters.slice(1).map(({ id, label }) => <div className="media-stat" key={id}><span>{label}</span><strong>{counts(id as MediaKind)}</strong></div>)}</div>
    <div className="section-toolbar media-toolbar"><div className="filter-tabs" role="tablist" aria-label="Filtrer les médias">{filters.map((item) => <button key={item.id} role="tab" aria-selected={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}<small>{item.id === 'all' ? items.length : counts(item.id as MediaKind)}</small></button>)}</div><label className="search page-search"><Search size={17}/><input aria-label="Rechercher un média" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un fichier…"/></label></div>
    <div className="media-grid">{shown.map((item) => { const Icon = icons[item.kind]; return <button className="media-card" key={item.id} onClick={() => setActive(item)}><div className={`media-thumb media-${item.kind}`}>{item.src ? <img src={item.src} alt={item.name}/> : <div className="media-placeholder"><Icon size={31}/><span>VISUEL DE DÉMO</span></div>}{item.kind === 'video' && <span className="play-badge"><Play size={15} fill="currentColor"/></span>}<span className="media-kind">{labels[item.kind]}</span></div><div className="media-card-copy"><strong>{item.name}</strong><span>{new Date(item.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}<i/> {item.size}</span></div></button>; })}{!shown.length && <div className="empty-state"><Search size={22}/><strong>Aucun média trouvé</strong></div>}</div>
    <p className="privacy-note media-note">Les trois images sont des fichiers locaux de la démo. Les entrées vidéo, audio et documents sont des exemples d’interface : aucun fichier source ou lecture n’est fourni.</p>
    {active && <Modal title={active.name} onClose={() => setActive(undefined)} wide><div className="media-preview">{active.src ? <img src={active.src} alt={active.name}/> : <div className="media-preview-placeholder">{(() => { const Icon = icons[active.kind]; return <Icon size={42}/>; })()}<strong>Exemple d’interface · contenu non fourni</strong></div>}<div className="media-preview-info"><span className="detail-kicker">{labels[active.kind].toUpperCase()} · DÉMONSTRATION</span><p>{active.description}</p><span>{active.source} · {active.size}</span></div></div></Modal>}
  </main>;
}
