import { beforeEach, describe, expect, it } from 'vitest';
import { memoryChatService, resetDemoChatState } from './chatService';
import { demoService } from './demoService';

describe('services de démonstration WApp', () => {
  beforeEach(() => resetDemoChatState());

  it('liste les conversations et marque les échanges comme lus ou non lus', async () => {
    const before = await memoryChatService.listConversations();
    expect(before.length).toBeGreaterThan(0);
    const unread = before.find((conversation) => conversation.unread > 0);
    expect(unread).toBeDefined();
    await memoryChatService.markRead(unread!.id);
    expect((await memoryChatService.listConversations()).find((conversation) => conversation.id === unread!.id)?.unread).toBe(0);
    await memoryChatService.markUnread(unread!.id);
    expect((await memoryChatService.listConversations()).find((conversation) => conversation.id === unread!.id)?.unread).toBeGreaterThan(0);
  });

  it('enregistre un message et la référence de pièce jointe dans le fil local', async () => {
    const conversation = (await memoryChatService.listConversations())[0];
    await memoryChatService.sendMessage(conversation.id, '  Réponse de test  ');
    await memoryChatService.attachFile(conversation.id, { name: 'maquette.png', mimeType: 'image/png', size: 2048 });
    const messages = await memoryChatService.listMessages(conversation.id);
    expect(messages.at(-2)?.text).toBe('Réponse de test');
    expect(messages.at(-1)?.attachment).toEqual({ name: 'maquette.png', mimeType: 'image/png', size: 2048 });
    expect(messages.at(-1)?.mine).toBe(true);
  });

  it('persiste les préférences en mémoire et signale les sauvegardes comme simulations', () => {
    const preferences = demoService.getSettings();
    demoService.updateSettings({ ...preferences, theme: 'light' });
    expect(demoService.getSettings().theme).toBe('light');
    const entry = demoService.createBackup();
    expect(entry.status).toBe('simulated');
    expect(entry.description).toContain('aucune archive');
    expect(demoService.listBackups()[0]?.id).toBe(entry.id);
  });
});
