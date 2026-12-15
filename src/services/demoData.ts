import type { BackupRecord, Contact, Conversation, Group, MediaItem, Message, UserSettings } from '../types';

const now = Date.now();
const ago = (minutes: number) => now - minutes * 60_000;

export const demoContacts: Contact[] = [
  { id: 'lea', name: 'Léa Martin', phone: '+33 6 12 34 56 78', email: 'lea.martin@example.test', about: 'Toujours partante pour une nouvelle idée.', online: true, lastSeen: 'En ligne' },
  { id: 'noah', name: 'Noah Bernard', phone: '+33 6 23 45 67 89', email: 'noah.bernard@example.test', about: 'Photographie, café et grands espaces.', online: false, lastSeen: 'Vu aujourd’hui à 14:32' },
  { id: 'emma', name: 'Emma Petit', phone: '+33 6 34 56 78 90', email: 'emma.petit@example.test', about: 'En route, mais jamais loin.', online: true, lastSeen: 'En ligne' },
  { id: 'lucas', name: 'Lucas Robert', phone: '+33 6 45 67 89 01', email: 'lucas.robert@example.test', about: 'Design, randonnée et playlists.', online: false, lastSeen: 'Vu aujourd’hui à 12:08' },
  { id: 'ines', name: 'Inès Moreau', phone: '+33 6 56 78 90 12', email: 'ines.moreau@example.test', about: 'Les bonnes choses se partagent.', online: true, lastSeen: 'En ligne' },
  { id: 'hugo', name: 'Hugo Simon', phone: '+33 6 67 89 01 23', email: 'hugo.simon@example.test', about: 'Réunions courtes, idées longues.', online: false, lastSeen: 'Vu hier à 20:14' },
  { id: 'camille', name: 'Camille Laurent', phone: '+33 6 78 90 12 34', email: 'camille.laurent@example.test', about: 'À la recherche de la lumière parfaite.', online: true, lastSeen: 'En ligne' },
];

export const demoGroups: Group[] = [
  { id: 'atelier', name: 'Atelier créatif', description: 'Le coin des idées, des maquettes et des retours constructifs.', createdAt: '12 mars 2024', members: ['lea', 'emma', 'lucas', 'ines'], isAdmin: true, groupId: 'group-atelier' },
  { id: 'weekend', name: 'Cap sur le week-end', description: 'On s’organise, on explore, on improvise.', createdAt: '4 juin 2024', members: ['noah', 'lea', 'hugo', 'camille'], isAdmin: false, groupId: 'group-weekend' },
  { id: 'equipe', name: 'Équipe produit', description: 'Suivi de projet et échanges du quotidien.', createdAt: '18 septembre 2024', members: ['emma', 'hugo', 'lucas', 'camille', 'ines'], isAdmin: true, groupId: 'group-equipe' },
];

export const demoConversations: Conversation[] = [
  { id: 'c-lea', name: 'Léa Martin', contactId: 'lea', isGroup: false, unread: 2, online: true, about: 'Toujours partante pour une nouvelle idée.' },
  { id: 'c-atelier', name: 'Atelier créatif', groupId: 'atelier', isGroup: true, unread: 0, about: 'Le coin des idées et des maquettes.' },
  { id: 'c-noah', name: 'Noah Bernard', contactId: 'noah', isGroup: false, unread: 0, online: false, about: 'Photographie, café et grands espaces.' },
  { id: 'c-weekend', name: 'Cap sur le week-end', groupId: 'weekend', isGroup: true, unread: 3, about: 'On s’organise, on explore, on improvise.' },
  { id: 'c-emma', name: 'Emma Petit', contactId: 'emma', isGroup: false, unread: 0, online: true, about: 'En route, mais jamais loin.' },
  { id: 'c-lucas', name: 'Lucas Robert', contactId: 'lucas', isGroup: false, unread: 0, online: false, about: 'Design, randonnée et playlists.' },
  { id: 'c-equipe', name: 'Équipe produit', groupId: 'equipe', isGroup: true, unread: 0, about: 'Suivi de projet et échanges du quotidien.' },
];

export const demoMessages: Message[] = [
  { id: 'm1', conversationId: 'c-lea', text: 'J’ai regardé la nouvelle direction visuelle, c’est très prometteur.', sentAt: ago(52), mine: false },
  { id: 'm2', conversationId: 'c-lea', text: 'Merci ! J’ai peaufiné les teintes et les espacements ce matin.', sentAt: ago(47), mine: true },
  { id: 'm3', conversationId: 'c-lea', text: 'La version mobile est beaucoup plus claire aussi.', sentAt: ago(15), mine: false },
  { id: 'm4', conversationId: 'c-atelier', text: 'Les nouvelles pistes sont dans le dossier partagé.', sentAt: ago(95), mine: false, author: 'Inès' },
  { id: 'm5', conversationId: 'c-atelier', text: 'Super, je les regarde après le déjeuner.', sentAt: ago(84), mine: true },
  { id: 'm6', conversationId: 'c-noah', text: 'J’ai ajouté quelques photos de la côte au dossier.', sentAt: ago(156), mine: false },
  { id: 'm7', conversationId: 'c-noah', text: 'La lumière est superbe. Merci pour le partage !', sentAt: ago(126), mine: true },
  { id: 'm8', conversationId: 'c-weekend', text: 'On confirme le départ samedi matin ?', sentAt: ago(215), mine: false, author: 'Camille' },
  { id: 'm9', conversationId: 'c-weekend', text: 'Oui, 9 h devant la gare !', sentAt: ago(196), mine: false, author: 'Hugo' },
  { id: 'm10', conversationId: 'c-weekend', text: 'Parfait, je prépare une petite liste.', sentAt: ago(183), mine: true },
  { id: 'm11', conversationId: 'c-emma', text: 'Tu as reçu la maquette ?', sentAt: ago(430), mine: true },
  { id: 'm12', conversationId: 'c-emma', text: 'Oui, je te fais un retour cet après-midi.', sentAt: ago(398), mine: false },
  { id: 'm13', conversationId: 'c-lucas', text: 'La palette fonctionne très bien avec le fond marine.', sentAt: ago(1160), mine: false },
  { id: 'm14', conversationId: 'c-equipe', text: 'Point produit décalé à 15 h. Je partage le compte rendu ensuite.', sentAt: ago(1430), mine: true },
];

export const demoMedia: MediaItem[] = [
  { id: 'media-coast', kind: 'image', name: 'Côte turquoise.jpg', date: ago(156), size: '1,8 Mo', description: 'Vue aérienne des vagues et de la côte.', src: '/media/coast.jpg', source: 'Unsplash — visuel inclus dans la démo' },
  { id: 'media-workspace', kind: 'image', name: 'Espace de travail.jpg', date: ago(395), size: '1,2 Mo', description: 'Bureau lumineux et matériel de travail.', src: '/media/workspace.jpg', source: 'Unsplash — visuel inclus dans la démo' },
  { id: 'media-architecture', kind: 'image', name: 'Architecture bleue.jpg', date: ago(980), size: '1,4 Mo', description: 'Détails graphiques d’une architecture contemporaine.', src: '/media/architecture.jpg', source: 'Unsplash — visuel inclus dans la démo' },
  { id: 'media-clip', kind: 'video', name: 'Escapade du week-end.mp4', date: ago(1280), size: '—', description: 'Entrée vidéo de démonstration. Le fichier vidéo source n’est pas inclus.', source: 'Élément de démonstration' },
  { id: 'media-audio', kind: 'audio', name: 'Note vocale.m4a', date: ago(560), size: '—', description: 'Entrée audio de démonstration. Aucun enregistrement source n’est inclus.', source: 'Élément de démonstration' },
  { id: 'media-brief', kind: 'document', name: 'Brief créatif.pdf', date: ago(2400), size: '—', description: 'Document fictif pour illustrer la catégorie. Aucun PDF source n’est inclus.', source: 'Élément de démonstration' },
  { id: 'media-checklist', kind: 'document', name: 'Liste du week-end.docx', date: ago(3200), size: '—', description: 'Document fictif pour illustrer la catégorie. Aucun fichier source n’est inclus.', source: 'Élément de démonstration' },
];

export const demoBackups: BackupRecord[] = [
  { id: 'backup-1', createdAt: ago(60 * 24), size: '—', status: 'simulated', description: 'Entrée d’historique d’exemple — aucune sauvegarde réelle.' },
  { id: 'backup-2', createdAt: ago(60 * 24 * 4), size: '—', status: 'simulated', description: 'Entrée d’historique d’exemple — aucune sauvegarde réelle.' },
  { id: 'backup-3', createdAt: ago(60 * 24 * 9), size: '—', status: 'simulated', description: 'Entrée d’historique d’exemple — aucune sauvegarde réelle.' },
];

export const defaultSettings: UserSettings = {
  profile: { name: 'Ruben Germain', status: 'Disponible', about: 'Bienvenue dans mon espace de démonstration.' },
  theme: 'dark',
  notifications: { messages: true, groups: true, sound: false },
  privacy: { lastSeen: 'contacts', photo: 'everyone', readReceipts: true },
  preferences: { language: 'fr', enterToSend: true, compactMode: false },
};
