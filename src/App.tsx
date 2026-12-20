import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider } from './contexts/AuthContext';
import { DataProvider } from './contexts/DataContext';
import { CinematicIntro } from './components/CinematicIntro';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { AuthModal } from './components/AuthModal';
import { VeoGuideModal } from './components/VeoGuideModal';
import { HomePage } from './pages/HomePage';
import { ProductsPage } from './pages/ProductsPage';
import { LiveMarketPage } from './pages/LiveMarketPage';
import { SellProducePage } from './pages/SellProducePage';
import { RequestVisitPage } from './pages/RequestVisitPage';
import { MarketIntelligencePage } from './pages/MarketIntelligencePage';
import { AboutContactPage } from './pages/AboutContactPage';
import { CustomerPortalPage } from './pages/CustomerPortalPage';
import { AdminPanelPage } from './pages/AdminPanelPage';
import { PageRoute } from './types/domain';

const INTRO_STORAGE_KEY = 'adarsh_traders_intro_seen_v1';

function AppShell() {
  const [currentPage, setCurrentPage] = useState<PageRoute>('home');
  const [showIntro, setShowIntro] = useState(false);
  const [veoModalOpen, setVeoModalOpen] = useState(false);

  useEffect(() => {
    try {
      const seen = window.localStorage.getItem(INTRO_STORAGE_KEY);
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!seen && !reducedMotion) {
        setShowIntro(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleIntroComplete = () => {
    setShowIntro(false);
    try {
      window.localStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleReplayIntro = () => {
    setCurrentPage('home');
    setShowIntro(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0d0c] text-[#f5efe2]">
      {showIntro && <CinematicIntro onComplete={handleIntroComplete} />}

      <Header currentPage={currentPage} onNavigate={setCurrentPage} />

      <main className="flex-1">
        {currentPage === 'home' && (
          <HomePage onNavigate={setCurrentPage} onReplayIntro={handleReplayIntro} />
        )}
        {currentPage === 'products' && <ProductsPage onNavigate={setCurrentPage} />}
        {currentPage === 'live-market' && <LiveMarketPage onNavigate={setCurrentPage} />}
        {currentPage === 'sell' && <SellProducePage onNavigate={setCurrentPage} />}
        {currentPage === 'visit' && <RequestVisitPage onNavigate={setCurrentPage} />}
        {currentPage === 'intelligence' && <MarketIntelligencePage />}
        {currentPage === 'about' && (
          <AboutContactPage
            mode="about"
            onNavigate={setCurrentPage}
            onReplayIntro={handleReplayIntro}
            onOpenVeoGuide={() => setVeoModalOpen(true)}
          />
        )}
        {currentPage === 'contact' && (
          <AboutContactPage
            mode="contact"
            onNavigate={setCurrentPage}
            onReplayIntro={handleReplayIntro}
            onOpenVeoGuide={() => setVeoModalOpen(true)}
          />
        )}
        {currentPage === 'portal' && <CustomerPortalPage onNavigate={setCurrentPage} />}
        {currentPage === 'admin' && <AdminPanelPage />}
      </main>

      <Footer
        onNavigate={setCurrentPage}
        onReplayIntro={handleReplayIntro}
        onOpenVeoGuide={() => setVeoModalOpen(true)}
      />

      <AuthModal />
      <VeoGuideModal open={veoModalOpen} onClose={() => setVeoModalOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <DataProvider>
          <AppShell />
        </DataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
