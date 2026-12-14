export default function Avatar({ name }: { name: string }) {
  const hue = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 360;
  const initials = name.split(' ').map(w => w[0]).slice(0, 2).join('');
  return <span className="avatar" style={{ background: `hsl(${hue} 30% 30%)` }} aria-hidden>{initials}</span>;
}
