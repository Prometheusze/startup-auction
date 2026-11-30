import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { TopNav } from './components/layout/TopNav';
import { SessionProvider } from './contexts/SessionContext';
import { AdminPage } from './pages/AdminPage';
import { HomePage } from './pages/HomePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ParticipantPage } from './pages/ParticipantPage';
import { RulebookPage } from './pages/RulebookPage';

export default function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <div className="min-h-screen bg-[#09090B] text-[#F5F3EF]">
          <TopNav />
          <main>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/participant" element={<ParticipantPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/rulebook" element={<RulebookPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </SessionProvider>
    </BrowserRouter>
  );
}
