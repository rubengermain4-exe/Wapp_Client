export default function Avatar({ name }: { name: string }) {
  const tone = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 3;
  const initials = name.split(' ').map(w => w[0]).slice(0, 2).join('');
  return <span className={`avatar tone${tone}`} aria-hidden>{initials}</span>;
}
