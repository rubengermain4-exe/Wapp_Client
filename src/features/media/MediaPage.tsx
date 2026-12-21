import { Link } from 'react-router-dom';
import {
  ArrowRight,
  AudioLines,
  FileText,
  Image as ImageIcon,
  Images,
  MessageSquare,
  Search,
  Video,
} from 'lucide-react';
import PageHeading from '../../components/PageHeading';

type MediaKind = 'image' | 'video' | 'document' | 'audio';

const mediaKinds: Array<{ id: MediaKind; label: string }> = [
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Vidéos' },
  { id: 'document', label: 'Documents' },
  { id: 'audio', label: 'Audio' },
];

const filters: Array<{ id: 'all' | MediaKind; label: string }> = [
  { id: 'all', label: 'Tout' },
  ...mediaKinds,
];

const icons = {
  image: ImageIcon,
  video: Video,
  document: FileText,
  audio: AudioLines,
};

export default function MediaPage() {
  return (
    <main className="section-page">
      <PageHeading
        eyebrow="CONTENUS WHATSAPP"
        title="Médiathèque"
        description="Consultez et téléchargez les pièces jointes directement depuis leurs conversations."
        icon={Images}
        action={
          <Link className="secondary-button" to="/">
            <MessageSquare size={15} />
            Ouvrir les discussions
          </Link>
        }
      />

      <div className="media-summary">
        {mediaKinds.map(({ id, label }) => {
          const Icon = icons[id];
          return (
            <div className="media-stat" key={id}>
              <span className="media-stat-left">
                <span className="media-stat-icon" aria-hidden="true">
                  <Icon size={16} />
                </span>
                {label}
              </span>
              <strong>—</strong>
            </div>
          );
        })}
      </div>

      <div className="section-toolbar">
        <div
          className="segmented-control"
          aria-label="Filtres indisponibles tant que la médiathèque n’est pas synchronisée"
        >
          {filters.map(({ id, label }) => (
            <button
              type="button"
              key={id}
              disabled
              aria-disabled="true"
              title="Disponible après intégration de la médiathèque"
            >
              {label}
            </button>
          ))}
        </div>

        <label className="search page-search">
          <Search size={16} />
          <input
            aria-label="Recherche de médias indisponible"
            disabled
            placeholder="Recherche indisponible"
          />
        </label>
      </div>

      <section className="placeholder-panel">
        <div className="empty-state" role="status">
          <span className="empty-state-icon">
            <Images size={26} />
          </span>
          <strong>Vue globale non synchronisée</strong>
          <span>
            Les médias reçus et envoyés (photos, vidéos, audios et documents
            jusqu’à 15 Mo) restent consultables depuis la conversation
            correspondante.
          </span>
          <Link className="primary-button" to="/" style={{ marginTop: 8 }}>
            Accéder aux conversations
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>
    </main>
  );
}
