import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';

export function PublicHeader() {
  return <header className="topbar">
    <Link to="/churches" className="brand"><BrandLogo/><span>Onebody<span className="font-normal">Music</span></span></Link>
    <div className="topbar-actions">
      <ThemeToggle/>
      <Link className="btn secondary" to="/login">Sign in</Link>
      <Link className="btn" to="/register">Join a church</Link>
    </div>
  </header>;
}
