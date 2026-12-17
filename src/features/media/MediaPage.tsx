import { AudioLines, FileText, Images, Image as ImageIcon, Search, Video } from 'lucide-react';
import PageHeading from '../../components/PageHeading';

type MediaKind = 'image' | 'video' | 'document' | 'audio';
const mediaKinds: Array<{ id: MediaKind; label: string }> = [{ id: 'image', label: 'Images' }, { id: 'video', label: 'Vidéos' }, { id: 'document', label: 'Documents' }, { id: 'audio', label: 'Audio' }];
const filters: Array<{ id: 'all' | MediaKind; label: string }> = [{ id: 'all', label: 'Tout' }, ...mediaKinds];
const icons = { image: ImageIcon, video: Video, document: FileText, audio: AudioLines };
export default function MediaPage() {
  return <main className="section-page">
    <PageHeading eyebrow="CONTENUS WHATSAPP" title="Médiathèque" description="Consultez et téléchargez les pièces jointes depuis leurs conversations WhatsApp." icon={Images} action={<span className="local-only-pill">Voir dans les conversations</span>}/>
    <div className="media-summary">{mediaKinds.map(({ id, label }) => { const Icon = icons[id]; return <div className="media-stat" key={id}><span><Icon size={14}/> {label}</span><strong>—</strong></div>; })}</div>
    <div className="section-toolbar media-toolbar"><div className="filter-tabs" aria-label="Filtres indisponibles tant que la médiathèque n’est pas synchronisée">{filters.map(({ id, label }) => <button type="button" key={id} disabled aria-disabled="true" title="Disponible après intégration de la médiathèque">{label}<small>—</small></button>)}</div><label className="search page-search unavailable-search"><Search size={17}/><input aria-label="Recherche de médias indisponible" disabled placeholder="Recherche indisponible"/></label></div>
    <div className="media-grid"><div className="empty-state media-empty-state" role="status"><Images size={24}/><strong>Vue globale non synchronisée</strong><span>Les médias reçus et envoyés restent consultables depuis la conversation correspondante.</span></div></div>
  </main>;
}
