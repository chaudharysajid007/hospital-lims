import NewOrder from './pages/NewOrder';
import Reports from './pages/Reports';
import TodayProcessed from './pages/TodayProcessed';
import ResultWorkspace from './pages/ResultWorkspace';
import WorkspaceList from './pages/WorkspaceList';
import WorkQueue from './pages/WorkQueue';
import BatchReceiving from './pages/BatchReceiving';
import TrackOrder from './pages/TrackOrder';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Layout from './components/Layout';

const Placeholder = ({ title }) => <h3>{title} (coming next)</h3>;

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" /> : <Login />} />
      <Route path="/" element={user ? <Layout /> : <Navigate to="/login" />}>
        <Route index element={<Navigate to="/track" />} />
        <Route path="track" element={<TrackOrder />} />
        <Route path="receiving" element={<BatchReceiving />} />
        <Route path="queue" element={<WorkQueue />} />
        <Route path="workspace" element={<WorkspaceList />} />
        <Route path="workspace/:id" element={<ResultWorkspace />} />
        <Route path="processed" element={<TodayProcessed />} />
        <Route path="reports" element={<Reports />} />
      </Route>
      <Route path="new-order" element={<NewOrder />} />
    </Routes>
  );
}