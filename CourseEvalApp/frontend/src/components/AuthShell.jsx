import PropTypes from 'prop-types';
import { ThemeToggle } from '../theme';
import Logo from './Logo';

export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-page px-4">
      <ThemeToggle className="absolute right-5 top-5" />
      <div className="w-full max-w-sm">
        <p className="mb-6 flex items-center justify-center gap-2.5 font-serif text-xl text-ink"><Logo className="h-9 w-auto" />CourseLens</p>
        <div className="card">
          <h1 className="font-serif text-xl font-medium text-ink">{title}</h1>
          {subtitle && <p className="mb-6 mt-1 text-sm text-ink-muted">{subtitle}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}

AuthShell.propTypes = { title: PropTypes.string.isRequired, subtitle: PropTypes.string, children: PropTypes.node };
