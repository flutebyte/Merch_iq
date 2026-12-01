import React, { useCallback, useState } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import Onboarding from './screens/Onboarding';
import ImportWizard from './screens/ImportWizard';
import PhotoCapture from './screens/PhotoCapture';
import Dashboard from './screens/Dashboard';
import Inventory from './screens/Inventory';
import ProductDetailRoute from './screens/ProductDetailRoute';
import ActionCenter from './screens/ActionCenter';
import SalesScreen from './screens/SalesScreen';
import SalesIntelligence from './screens/SalesIntelligence';
import Settings from './screens/Settings';
import Sidebar from './components/Sidebar';
import MobileBottomNav from './components/MobileBottomNav';
import { useAuth } from './contexts/AuthContext';
import { useFetch } from './hooks/useApi';

const STAGE_PATH = { onboarding: '/onboarding', import: '/import', photo: '/photo', app: '/dashboard' };

export default function MainApp() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [appStage, setAppStage] = useState(
    () => localStorage.getItem('inv_appStage') || 'onboarding'
  );

  const changeStage = useCallback((stage) => {
    localStorage.setItem('inv_appStage', stage);
    setAppStage(stage);
    navigate(STAGE_PATH[stage], { replace: true });
  }, [navigate]);

  const { data: actionData } = useFetch(
    isAuthenticated && appStage === 'app' ? '/action-queue' : null
  );
  const actionCount = actionData?.total || 0;

  const handleNavigate = (screen) => {
    if (screen === 'photo') { changeStage('photo'); return; }
    navigate(`/${screen}`);
  };

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  if (appStage !== 'app') {
    return (
      <Routes>
        <Route
          path="onboarding"
          element={
            <Onboarding
              onComplete={(action) => changeStage(action === 'import' || action === 'erp' ? 'import' : 'photo')}
            />
          }
        />
        <Route
          path="import"
          element={
            <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
              <ImportWizard onComplete={() => changeStage('app')} />
            </div>
          }
        />
        <Route
          path="photo"
          element={
            <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
              <PhotoCapture onComplete={() => changeStage('app')} />
            </div>
          }
        />
        <Route path="*" element={<Navigate to={STAGE_PATH[appStage]} replace />} />
      </Routes>
    );
  }

  const current = location.pathname.split('/')[1] || 'dashboard';

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar
        current={current}
        onNavigate={handleNavigate}
        onReset={() => changeStage('onboarding')}
      />
      <main style={{ flex: 1, overflowY: 'auto', background: 'var(--bg)' }}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard onNavigate={handleNavigate} />} />
          <Route
            path="inventory"
            element={<Inventory onSelectProduct={(p) => navigate(`/inventory/${p.id}`)} onNavigate={handleNavigate} />}
          />
          <Route path="inventory/:productId" element={<ProductDetailRoute />} />
          <Route path="import" element={<ImportWizard onComplete={() => navigate('/inventory')} />} />
          <Route
            path="actions"
            element={<ActionCenter onNavigate={handleNavigate} onSelectProduct={(id) => navigate(`/inventory/${id}`)} />}
          />
          <Route path="sales" element={<SalesScreen onNavigate={handleNavigate} />} />
          <Route path="sales-intelligence" element={<SalesIntelligence onNavigate={handleNavigate} />} />
          <Route path="settings" element={<Settings key="settings" />} />
          <Route path="integrations" element={<Settings key="integrations" initialTab="integrations" />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
        <div className="mobile-nav-spacer" />
      </main>
      <MobileBottomNav
        current={current}
        onNavigate={handleNavigate}
        actionCount={actionCount}
      />
    </div>
  );
}
