import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import toast from 'react-hot-toast';
import { api, formatMoney } from './api';

/**
 * What pays for the professor's analyses (lab credit or their own key), shared by the credits chip in the sidebar,
 * the New analysis page and the Account page, so a switch in one place shows everywhere at once.
 */
const CreditsContext = createContext({ credits: null, refresh: () => {}, setCredits: () => {}, switchFunding: async () => {} });

export function CreditsProvider({ children }) {
  const [credits, setCredits] = useState(null);

  const refresh = useCallback(async () => {
    try {
      setCredits(await api('/me/credits'));
    } catch {
      /* signed out or offline: the chip just stays hidden */
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const switchFunding = useCallback(async (use) => {
    try {
      const next = await api('/me/funding', { method: 'PUT', body: { use } });
      setCredits(next);
      toast.success(use === 'own' ? 'Your analyses now use your own key' : 'Your analyses now use lab credit');
      return next;
    } catch (err) {
      toast.error(err.message);
      return null;
    }
  }, []);

  // Change the model the saved key runs with; saved at once (no separate confirm button to miss)
  const changeModel = useCallback(async (provider, model) => {
    try {
      const next = await api('/me/api-model', { method: 'PUT', body: { provider, model } });
      setCredits(next);
      toast.success(`Your key now uses ${next.api_model_label}`);
      return next;
    } catch (err) {
      toast.error(err.message);
      return null;
    }
  }, []);

  const value = useMemo(() => ({ credits, refresh, setCredits, switchFunding, changeModel }),
    [credits, refresh, switchFunding, changeModel]);
  return <CreditsContext.Provider value={value}>{children}</CreditsContext.Provider>;
}

CreditsProvider.propTypes = { children: PropTypes.node.isRequired };

export const useCredits = () => useContext(CreditsContext);

/** Short text for the chip: "Lab credit · $24.50 left", "Lab credit · unlimited", "Your key · Work OpenAI". */
export function shortFunding(credits) {
  if (!credits) return '';
  if (credits.funding === 'own') {
    return credits.has_own_key ? `Your key · ${credits.api_key_name || credits.api_provider_name}` : 'Add your API key';
  }
  if (credits.remaining_usd !== null && credits.remaining_usd !== undefined) return `Lab credit · ${formatMoney(credits.remaining_usd)} left`;
  return 'Lab credit · unlimited';
}

/** True when the professor's lab credit is used up (or nearly), so the chip can draw attention to it. */
export const labCreditLow = (credits) => credits?.funding === 'lab' && credits.remaining_usd !== null
  && credits.remaining_usd !== undefined && credits.remaining_usd < 5;
