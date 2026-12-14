import Overview from '../components/Overview';
import { useNavigate } from 'react-router-dom';

export default function DashboardPage() {
  const navigate = useNavigate();
  return <Overview onNavigate={(key) => navigate(key === 'overview' ? '/' : `/${key}`)} />;
}
