import { useMemo, useState } from 'react';
import { MessageCircle, Search, X } from 'lucide-react';
import type { ConversationSummary } from '../../types';
import Avatar from '../../components/Avatar';
import { time } from '../../components/format';

interface Props {
  conversations: ConversationSummary[];
  selectedId?: string;
  onSelect(id: string): void;
  connected: boolean;
}

export default function ConversationList({
  conversations,
  selectedId,
  onSelect,
  connected,
}: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'groups'>('all');

  const filtered = useMemo(() => {
    const value = query.trim().toLocaleLowerCase();
    return conversations.filter((chat) => {
      const matchesQuery =
        !value ||
        chat.name.toLocaleLowerCase().includes(value) ||
        chat.id.toLocaleLowerCase().includes(value);
      const matchesFilter =
        filter === 'all' || (filter === 'unread' ? chat.unread > 0 : chat.isGroup);
      return matchesQuery && matchesFilter;
    });
  }, [conversations, query, filter]);

  return (
    <aside className="list">
      <div className="list-heading">
        <h1>Discussions</h1>
        <span className="list-heading-count">
          {filtered.length}
        </span>
      </div>

      <label className="search">
        <Search size={16} />
        <input
          aria-label="Rechercher une conversation"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher…"
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            aria-label="Effacer la recherche"
            onClick={() => setQuery('')}
          >
            <X size={12} />
          </button>
        )}
      </label>

      <div
        className="segmented-control conversation-filters"
        role="group"
        aria-label="Filtrer les discussions"
      >
        <button
          type="button"
          aria-pressed={filter === 'all'}
          onClick={() => setFilter('all')}
        >
          Toutes
        </button>
        <button
          type="button"
          aria-pressed={filter === 'unread'}
          onClick={() => setFilter('unread')}
        >
          Non lues
        </button>
        <button
          type="button"
          aria-pressed={filter === 'groups'}
          onClick={() => setFilter('groups')}
        >
          Groupes
        </button>
      </div>

      <div className="conversation-items">
        {filtered.map((chat) => (
          <button
            key={chat.id}
            type="button"
            className={`conversation-item${selectedId === chat.id ? ' selected' : ''}${chat.unread > 0 ? ' has-unread' : ''}`}
            onClick={() => onSelect(chat.id)}
          >
            <span className="conversation-item-avatar">
              <Avatar name={chat.name} src={chat.avatarUrl} />
              {chat.presence === 'available' && (
                <i className="avatar-presence-dot" aria-hidden="true" />
              )}
            </span>

            <span className="conversation-item-copy">
              <span className="conversation-item-top">
                <strong>{chat.name}</strong>
                {chat.last?.sentAt ? (
                  <span className="conversation-item-time">
                    {time(chat.last.sentAt)}
                  </span>
                ) : null}
              </span>
              <span className="conversation-item-bottom">
                <small>
                  {chat.presence === 'composing'
                    ? 'écrit…'
                    : chat.presence === 'recording'
                      ? 'enregistre un audio…'
                      : chat.last?.text ||
                        (chat.isGroup ? 'Groupe WhatsApp' : 'Aucune prévisualisation')}
                </small>
                {chat.unread > 0 && (
                  <span className="unread-badge">{chat.unread}</span>
                )}
              </span>
            </span>
          </button>
        ))}

        {!filtered.length && (
          <div className="no-conversations" role="status">
            <div className="no-conversations-icon">
              <MessageCircle size={22} />
            </div>
            <strong>
              {query
                ? 'Aucun résultat'
                : connected
                  ? 'Aucune conversation reçue'
                  : 'WhatsApp déconnecté'}
            </strong>
            <p>
              {query
                ? 'Essayez un autre nom ou numéro.'
                : connected
                  ? 'Les discussions apparaîtront dès que WhatsApp transmettra leur historique ou de nouveaux messages.'
                  : 'Connectez votre compte WhatsApp pour charger les discussions.'}
            </p>
          </div>
        )}
      </div>

      <div className="list-bottom">
        <span className={`connection-dot${connected ? '' : ' is-offline'}`} />
        <span>
          {connected ? 'Synchronisation locale active' : 'En attente de connexion'}
        </span>
      </div>
    </aside>
  );
}
