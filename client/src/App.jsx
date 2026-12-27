import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Layout from './components/Layout';
import Home from './pages/Home';
import TrackOrder from './pages/TrackOrder';
import BatchReceiving from './pages/BatchReceiving';
import WorkQueue from './pages/WorkQueue';
import WorkspaceList from './pages/WorkspaceList';
import ResultWorkspace from './pages/ResultWorkspace';
import TodayProcessed from './pages/TodayProcessed';
import Reports from './pages/Reports';
import NewOrder from './pages/NewOrder';
import Users from './pages/Users';
import { safeNext } from './utils/draftBackup';

export default function App() {
  const { user } = useAuth();
  const location = useLocation();
  const here = encodeURIComponent(location.pathname + location.search);

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={safeNext(location.search)} replace /> : <Login />} />
      <Route path="/" element={user ? <Layout /> : <Navigate to={`/login?next=${here}`} replace />}>
        <Route index element={<Home />} />
        <Route path="new-order" element={<NewOrder />} />
        <Route path="track" element={<TrackOrder />} />
        <Route path="receiving" element={<BatchReceiving />} />
        <Route path="queue" element={<WorkQueue />} />
        <Route path="workspace" element={<WorkspaceList />} />
        <Route path="workspace/:id" element={<ResultWorkspace />} />
        <Route path="processed" element={<TodayProcessed />} />
        <Route path="reports" element={<Reports />} />
        <Route path="users" element={<Users />} />
      </Route>
    </Routes>
  );
}