import { useEffect, useState } from 'react';

let deferredInstallPrompt = null;
const listeners = new Set();

function notifyListeners() {
  const snapshot = {
    canInstall: Boolean(deferredInstallPrompt),
    isInstalled: checkStandaloneMode(),
  };
  listeners.forEach((cb) => cb(snapshot));
}

export function checkStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyListeners();
  });
}

export async function triggerPwaInstall() {
  if (!deferredInstallPrompt) return 'unavailable';
  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  notifyListeners();
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    return choice?.outcome === 'accepted' ? 'accepted' : 'dismissed';
  } catch {
    return 'error';
  }
}

export function usePwaInstall() {
  const [state, setState] = useState(() => ({
    canInstall: Boolean(deferredInstallPrompt),
    isInstalled: checkStandaloneMode(),
  }));

  useEffect(() => {
    listeners.add(setState);
    return () => {
      listeners.delete(setState);
    };
  }, []);

  return {
    canInstall: state.canInstall,
    isInstalled: state.isInstalled,
    installApp: triggerPwaInstall,
  };
}
