import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { InvariaProvider } from './context/VoxGuardContext';
import { AppLayout } from './components/layout/AppLayout';
import { OverviewPage } from './pages/OverviewPage';
import { ConversationsPage } from './pages/ConversationsPage';
import { InvestigationsPage } from './pages/InvestigationsPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { PoliciesPage } from './pages/PoliciesPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';

export const App: React.FC = () => {
  return (
    <InvariaProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/audits" element={<ConversationsPage />} />
            <Route path="/investigations" element={<InvestigationsPage />} />
            <Route path="/incidents" element={<IncidentsPage />} />
            <Route path="/policies" element={<PoliciesPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/conversations" element={<Navigate to="/audits" replace />} />
            <Route path="/violations" element={<Navigate to="/incidents" replace />} />
            <Route path="/evaluations" element={<Navigate to="/audits" replace />} />
            <Route path="/live-monitoring" element={<Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </InvariaProvider>
  );
};

export default App;
