import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import './profile-pin.css';

export default function ProfilePin({ name, onSubmit, onBack }: { name: string; onSubmit: (pin: string) => Promise<void>; onBack: () => void }) {
  const [digits, setDigits] = useState(['', '', '', '']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [help, setHelp] = useState(false);
  const fields = useRef<(HTMLInputElement | null)[]>([]);
  const submitting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    fields.current[0]?.focus();
    return () => { mounted.current = false; };
  }, []);

  async function submit(value: string) {
    if (!/^\d{4}$/.test(value) || submitting.current) return;
    submitting.current = true;
    setBusy(true); setError('');
    try { await onSubmit(value); }
    catch (failure) {
      if (!mounted.current) return;
      setError(failure instanceof Error ? failure.message : 'The profile could not open. Please try again.');
      setDigits(['', '', '', '']);
    } finally {
      submitting.current = false;
      if (mounted.current) {
        setBusy(false);
        requestAnimationFrame(() => fields.current[0]?.focus());
      }
    }
  }
  function fill(index: number, value: string) {
    if (submitting.current) return;
    const numeric = value.replace(/\D/g, '');
    setError('');
    const next = [...digits];
    if (!numeric) next[index] = '';
    else {
      const start = numeric.length === 4 ? 0 : index;
      [...numeric.slice(0, 4 - start)].forEach((digit, offset) => { next[start + offset] = digit; });
      fields.current[Math.min(3, start + numeric.length)]?.focus();
    }
    setDigits(next);
    if (next.every(Boolean)) void submit(next.join(''));
  }
  function paste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    fill(index, event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4));
  }
  function key(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') { event.preventDefault(); onBack(); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault(); fields.current[Math.max(0, Math.min(3, index + (event.key === 'ArrowLeft' ? -1 : 1)))]?.focus();
    }
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      setDigits(current => current.map((value, position) => position === index - 1 ? '' : value));
      fields.current[index - 1]?.focus();
    }
  }
  return (
    <main className="profile-pin" aria-label={`${name} profile lock`}>
      <button className="profile-pin__back" onClick={onBack} aria-label="Back to profiles"><ArrowLeft size={24} /></button>
      <img className="profile-pin__brand" src="/brand/arlix-wordmark.svg" alt="ARLIX" />
      <section className="profile-pin__content">
        <p className="profile-pin__status">Profile Lock is currently on.</p>
        <h1>Enter your PIN to access this profile.</h1>
        <form onSubmit={event => { event.preventDefault(); void submit(digits.join('')); }} aria-label={`Unlock ${name}`} aria-busy={busy}>
          <div className={`profile-pin__digits${error ? ' has-error' : ''}`} role="group" aria-label="Four-digit profile PIN">
            {digits.map((digit, index) => <input
              key={index}
              ref={element => { fields.current[index] = element; }}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              maxLength={4}
              value={digit}
              disabled={busy}
              aria-label={`PIN digit ${index + 1}`}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'profile-pin-error' : undefined}
              onFocus={event => event.currentTarget.select()}
              onChange={event => fill(index, event.target.value)}
              onPaste={event => paste(index, event)}
              onKeyDown={event => key(index, event)}
            />)}
          </div>
          <div className="profile-pin__feedback" aria-live="polite">
            {busy && <span>Opening {name}’s profile…</span>}
            {error && <p id="profile-pin-error" role="alert">{error}</p>}
          </div>
          <button className="sr-only" type="submit" tabIndex={-1} disabled={busy}>Unlock profile</button>
        </form>
        <button className="profile-pin__forgot" onClick={() => setHelp(value => !value)} aria-expanded={help}>Forgot PIN?</button>
        {help && <p className="profile-pin__help">Ask the person who shared ARLIX with you to reset this profile PIN.</p>}
      </section>
    </main>
  );
}
