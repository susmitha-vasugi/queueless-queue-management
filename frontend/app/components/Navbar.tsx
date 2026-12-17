import { Link } from "react-router";

export function Navbar() {
  return (
    <header className="navbar">
      <Link to="/" className="brand" aria-label="Queueless home">
        <span className="brand-mark">Q</span>
        <span>Queueless</span>
      </Link>
      <nav className="nav-links" aria-label="Primary navigation">
        <Link to="/">Home</Link>
      </nav>
    </header>
  );
}

export default Navbar;
