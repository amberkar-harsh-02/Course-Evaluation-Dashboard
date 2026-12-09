import { Link } from 'react-router-dom';
import PropTypes from 'prop-types';
import { useAuth } from '../auth';
import { ThemeToggle } from '../theme';
import Logo from './Logo';

/** Top bar for the pages anyone can open (welcome and demo): the name, the demo, and sign-in or the reports. */
export default function PublicHeader({ onDemo = false }) {
  const { user } = useAuth();
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
        <Link to="/welcome" className="flex items-center gap-2 font-serif text-lg text-ink">
          <Logo />CourseLens
        </Link>
        <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label="Site">
          {/* On phones the hero already offers the demo, so the bar keeps just sign-in and the theme */}
          {!onDemo && <Link to="/demo" className="btn-secondary hidden px-3 py-1.5 sm:inline-flex">Try the demo</Link>}
          {user ? (
            <Link to="/" className="btn-primary px-3 py-1.5">Go to My reports</Link>
          ) : (
            <>
              <Link to="/login" className="btn-secondary px-3 py-1.5">Sign in</Link>
              <Link to="/register" className="btn-primary px-3 py-1.5">Request access</Link>
            </>
          )}
          <ThemeToggle className="ml-1" />
        </nav>
      </div>
    </header>
  );
}

PublicHeader.propTypes = { onDemo: PropTypes.bool };
