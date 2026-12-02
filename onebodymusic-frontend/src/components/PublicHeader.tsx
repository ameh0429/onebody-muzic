import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';

export function PublicHeader() {
  return <header className="topbar">
    <Link to="/churches" className="brand"><BrandLogo/><span>Onebody<span className="font-normal">Music</span></span></Link>
    <div className="topbar-actions">
      <Link className="btn secondary" to="/login">Sign in</Link>
      <Link className="btn" to="/register">Join a church</Link>
    </div>
  </header>;
}
