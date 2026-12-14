import { HashRouter, Route, Routes } from 'react-router-dom';
import Sidebar, { sections } from '../layout/Sidebar';
import ConversationsPage from '../features/conversations/ConversationsPage';

export default function App() {
  return (
    <HashRouter>
      <div className="shell">
        <Sidebar />
        <Routes>
          <Route path="/" element={<ConversationsPage />} />
          {sections.slice(1).map(s => (
            <Route key={s.path} path={s.path} element={
              <main className="soon"><s.icon size={40} /><h1>{s.label}</h1><p>Cette page arrive dans une prochaine étape.</p></main>
            } />
          ))}
        </Routes>
      </div>
    </HashRouter>
  );
}
