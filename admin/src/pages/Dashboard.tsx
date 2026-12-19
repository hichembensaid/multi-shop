import { useEffect, useState } from 'react';
import Overview from '../components/Overview';
import AdminOverview from '../components/AdminOverview';
import { getCurrentUser } from '../api';
import { useNavigate } from 'react-router-dom';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [userType, setUserType] = useState<string | null>(null);

  useEffect(() => {
    getCurrentUser().then((user) => setUserType(user.userType ?? 'shop')).catch(() => setUserType('shop'));
  }, []);

  if (!userType) return <div className="page-content"><div className="table-state" role="status">Chargement…</div></div>;
  if (userType === 'admin') return <AdminOverview onNavigate={(path) => navigate(path)} />;
  return <Overview onNavigate={(key) => navigate(key === 'overview' ? '/' : `/${key}`)} />;
}
