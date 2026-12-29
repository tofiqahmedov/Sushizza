import { useState, type FormEvent } from 'react';
import { ArrowRight, X } from 'lucide-react';

interface PasswordModalProps {
  onClose: () => void;
  onSubmit: (password: string) => Promise<void>;
}

/**
 * Intentionally minimal modal per user specification:
 * Shows ONLY "Şifrəni daxil edin" and the password field.
 */
export function PasswordModal({ onClose, onSubmit }: PasswordModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setError('');
    setSubmitting(true);
    try {
      await onSubmit(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Şifrə yanlışdır');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="password-prompt-label"
    >
      <div
        className="relative w-full max-w-xs rounded-2xl bg-white p-6 shadow-2xl animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Bağla"
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
        >
          <X className="h-4 w-4" />
        </button>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label
            id="password-prompt-label"
            htmlFor="admin-password-input"
            className="block pr-6 text-base font-semibold text-neutral-900"
          >
            Şifrəni daxil edin
          </label>

          <div className="flex items-center gap-2">
            <input
              id="admin-password-input"
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm text-neutral-900 outline-none transition-colors focus:border-[#F5B800]"
              autoComplete="current-password"
            />
            <button
              type="submit"
              disabled={submitting || !password}
              aria-label="Daxil ol"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5B800] text-[#161618] transition-colors hover:bg-[#DFA600] disabled:opacity-50"
            >
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>

          {error ? (
            <p className="text-xs font-medium text-[#B45309]" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </div>
    </div>
  );
}
