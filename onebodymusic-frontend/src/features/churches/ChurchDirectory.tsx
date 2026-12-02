import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useApi } from '../../lib/query';
import type { Church } from '../../lib/types';
import { Busy, Empty, Failure, Heading } from '../../components/ui';
import { BrandLogo } from '../../components/BrandLogo';
import { useAuth } from '../auth/AuthProvider';
import { ThemeToggle } from '../../components/ThemeToggle';

export default function ChurchDirectory() {
  const result = useApi<Church[]>('/churches');
  const { user } = useAuth();
  return <main className="main-content public-page">
    <header className="topbar"><Link to="/churches" className="brand"><BrandLogo/><span>Onebody<span className="font-normal">Music</span></span></Link><div className="topbar-actions"><ThemeToggle/>{user ? <Link className="btn secondary" to="/">Member space</Link> : <><Link className="btn secondary" to="/login">Sign in</Link><Link className="btn" to="/register">Join a church</Link></>}</div></header>
    <Heading eyebrow="ONE CHURCH. ONE SOUND." title="Find your church">Explore music shared by churches. Public songs are open to everyone; join a church to hear its members-only music.</Heading>
    {result.isPending ? <Busy/> : result.error ? <Failure error={result.error} retry={() => void result.refetch()}/> : !result.data.length ? <Empty title="No church libraries yet">Church libraries will appear here when they’re set up.</Empty> : <div className="library-grid">{result.data.map(church => <Link key={church.id} to={`/churches/${church.slug}`} className="library-card"><div className="church-logo-card">{church.logoImageUrl ? <img src={church.logoImageUrl} alt={`${church.name} logo`}/> : <BrandLogo/>}</div><h2>{church.name}</h2><p>{church.description || 'A church music community'}</p><p>{church.songCount} public songs · {church.memberCount} members</p><span className="text-accent font-semibold">Explore music <ArrowRight size={16}/></span></Link>)}</div>}
  </main>;
}
