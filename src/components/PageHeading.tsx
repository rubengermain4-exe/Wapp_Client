import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface Props {
  eyebrow: string;
  title: string;
  description: string;
  icon: LucideIcon;
  action?: ReactNode;
}

export default function PageHeading({ eyebrow, title, description, icon: Icon, action }: Props) {
  return (
    <header className="page-heading">
      <div className="page-heading-icon" aria-hidden="true">
        <Icon size={22} />
      </div>
      <div className="page-heading-copy">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="page-heading-action">{action}</div>}
    </header>
  );
}
