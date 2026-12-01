import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '../api';
import { labCreditLow, shortFunding, useCredits } from '../credits';

/**
 * A small, always-visible chip that says what pays for the next analysis ("Lab credit · $24.50 left" or
 * "Your key · Work OpenAI"). Selecting it opens a short panel with the details and, when allowed, a switch.
 */
export default function CreditChip() {
  const { credits, switchFunding } = useCredits();
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, [open]);

  if (!credits) return null;
  const own = credits.funding === 'own';
  const low = labCreditLow(credits);
  const dot = own ? 'bg-accent' : low ? 'bg-score-low' : 'bg-score-high';

  const doSwitch = async () => {
    if (await switchFunding(own ? 'lab' : 'own')) setOpen(false);
  };

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex w-full items-center gap-2 rounded-md border border-line bg-page px-2.5 py-1.5 text-left text-xs text-ink-soft transition-colors hover:border-ink-muted hover:text-ink"
        title="What pays for your analyses"
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
        <span className="truncate">{shortFunding(credits)}</span>
      </button>

      {open && (
        <div role="dialog" aria-label="AI credits"
             className="absolute left-0 right-0 z-30 mt-2 animate-fade-in rounded-md border border-line bg-paper p-3 text-xs text-ink-soft shadow-lg md:right-auto md:w-64">
          {own ? (
            <p>
              Your analyses use <strong className="text-ink">{credits.api_key_name ? `“${credits.api_key_name}”` : `your ${credits.api_provider_name} key`}</strong>
              {' '}({credits.api_provider_name} · {credits.api_model_label}, ending {credits.api_key_last4}). Your provider bills you directly.
            </p>
          ) : (
            <p>
              Your analyses use the <strong className="text-ink">lab&apos;s AI credit</strong>
              {credits.remaining_usd !== null && credits.remaining_usd !== undefined
                ? <>: {formatMoney(credits.remaining_usd)} of {formatMoney(credits.yearly_cap_usd)} left this year. A typical file uses about $5.</>
                : '.'}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {credits.can_switch && (
              <button type="button" className="btn-secondary px-2.5 py-1 text-xs" onClick={doSwitch}>
                {own ? 'Switch to lab credit' : `Switch to ${credits.api_key_name ? `“${credits.api_key_name}”` : 'your key'}`}
              </button>
            )}
            <Link to="/account" className="link" onClick={() => setOpen(false)}>
              {credits.has_own_key ? 'Manage your key' : 'Add your own API key'}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
