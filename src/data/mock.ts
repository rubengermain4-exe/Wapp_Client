import type { Conversation, Message } from '../types';
const ago = (min: number) => Date.now() - min * 60_000;
export const conversations: Conversation[] = [
  { id: 'c1', name: 'Awa Moussavou', isGroup: false, unread: 2, online: true },
  { id: 'c2', name: 'Équipe Design', isGroup: true, unread: 5 },
  { id: 'c3', name: 'Kevin Obame', isGroup: false, unread: 0 },
  { id: 'c4', name: 'Famille', isGroup: true, unread: 0 },
  { id: 'c5', name: 'Sarah Nzé', isGroup: false, unread: 0 },
];
const m = (conversationId: string, min: number, text: string, mine = false, author?: string): Message =>
  ({ id: `${conversationId}-${min}`, conversationId, text, sentAt: ago(min), mine, author });
export const messages: Message[] = [
  m('c1', 30, 'Salut ! Tu as avancé sur la maquette ?'),
  m('c1', 24, 'Oui, la version sombre est prête.', true),
  m('c1', 4, 'Super, tu peux me l’envoyer ?'),
  m('c1', 3, 'J’aimerais la voir avant ce soir.'),
  m('c2', 12, 'On valide le nouveau logo ?', false, 'Marc'),
  m('c3', 95, 'On se voit demain à 10 h.', true),
  m('c4', 300, 'N’oubliez pas le repas de dimanche.', false, 'Maman'),
  m('c5', 1500, 'Merci pour ton aide !'),
];
