'use client';

import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'jobvanta-install-dismissed';
const DISMISS_DAYS = 14;

function isDismissed(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at)) return false;
    return Date.now() - at < DISMISS_DAYS * 86400000;
  } catch {
    return false;
  }
}

function dismiss() {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // Storage may be blocked; just hide for this session.
  }
}

function isStandalone(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(nav.standalone) || window.matchMedia('(display-mode: standalone)').matches;
}

function isIOS(): boolean {
  const ua = window.navigator.userAgent || '';
  const touchMac = /Macintosh/.test(ua) && 'ontouchend' in document;
  return /iPhone|iPad|iPod/.test(ua) || touchMac;
}

/**
 * Shows an "Install JOBVANTA" button when the browser offers the install prompt.
 * On iOS Safari, where that event does not exist, shows a one-time Add to Home Screen hint.
 * The prompt stays hidden when the app is already installed or recently dismissed.
 */
export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (isStandalone() || isDismissed()) return;
    if (isIOS()) setShowIosHint(true);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setHidden(false);
    };
    const onInstalled = () => {
      setDeferred(null);
      setShowIosHint(false);
      setHidden(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!deferred) return;
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      // Ignore prompt errors.
    }
    setDeferred(null);
    setHidden(true);
  }

  function close() {
    dismiss();
    setHidden(true);
    setShowIosHint(false);
  }

  if (hidden && !showIosHint) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[min(92vw,340px)]">
      <div className="card flex items-start gap-3 p-3.5 shadow-pop">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          {showIosHint && !deferred ? <Share size={17} /> : <Download size={17} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-bold text-ink">Install JOBVANTA</p>
          {deferred ? (
            <>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">Add JOBVANTA to your home screen for quick access and notifications.</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" onClick={install} className="btn btn-primary btn-sm">
                  Install
                </button>
                <button type="button" onClick={close} className="btn btn-secondary btn-sm">
                  Not now
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Tap the Share button in Safari, then choose <span className="font-semibold text-ink">Add to Home Screen</span>.
              </p>
              <div className="mt-2.5">
                <button type="button" onClick={close} className="btn btn-secondary btn-sm">
                  Got it
                </button>
              </div>
            </>
          )}
        </div>
        <button type="button" onClick={close} className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft" aria-label="Dismiss install prompt">
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
