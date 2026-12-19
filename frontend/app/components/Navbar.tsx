import { Link } from "react-router";

export function Navbar() {
  return (
    <header className="navbar">
      <Link to="/" className="brand" aria-label="Queueless home">
        <span className="brand-mark">Q</span>
        <span>Queueless</span>
      </Link>
    </header>
  );
}

export default Navbar;
