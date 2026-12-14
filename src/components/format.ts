export const time = (t: number) =>
  new Date(t).toDateString() === new Date().toDateString()
    ? new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
