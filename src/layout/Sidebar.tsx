import { NavLink } from 'react-router-dom';
import { MessageSquare, User, Users, Images, DatabaseBackup, Settings } from 'lucide-react';
export const sections = [
 { path:'/',label:'Conversations',icon:MessageSquare },
 { path:'/contacts',label:'Contacts',icon:User },
 { path:'/groupes',label:'Groupes',icon:Users },
 { path:'/mediatheque',label:'Médiathèque',icon:Images },
 { path:'/sauvegardes',label:'Sauvegardes',icon:DatabaseBackup },
 { path:'/parametres',label:'Paramètres',icon:Settings },
];
export default function Sidebar(){return <nav className="sidebar" aria-label="Navigation principale">
 <img src="/logo.png" alt="WApp Client" width={42} height={42}/>
 {sections.map(({path,label,icon:Icon})=><NavLink key={path} to={path} end title={label} aria-label={label}><Icon size={19}/></NavLink>)}
 </nav>}
