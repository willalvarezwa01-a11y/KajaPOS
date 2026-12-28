import { useCallback, useEffect, useState } from 'react';
import type { AppReleaseManifest } from '../types/pos';
import {
  APP_APK_BASELINE_VERSION,
  hasApkUpdateAvailable,
  type KajaAppRole,
  pickNewerApkRelease,
  resolveApkDownloadUrlForRole,
} from '../utils/posMath';
import {
  fetchGitHubLatestApkRelease,
  fetchPublicApkReleaseCloud,
} from '../lib/firestoreStore';

function readStorageNumber(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : fallback;
  } catch {
    return fallback;
  }
}

function readStorageString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export function useAppUpdater(role: KajaAppRole) {
  const codeKey = `kajapos_installed_apk_code_${role}`;
  const nameKey = `kajapos_installed_apk_name_${role}`;
  const dismissKey = `kajapos_dismissed_apk_code_${role}`;

  const [installedVersionCode, setInstalledVersionCode] = useState<number>(() =>
    readStorageNumber(codeKey, APP_APK_BASELINE_VERSION.versionCode)
  );
  const [installedVersionName, setInstalledVersionName] = useState<string>(() =>
    readStorageString(nameKey, APP_APK_BASELINE_VERSION.versionName)
  );
  const [dismissedVersionCode, setDismissedVersionCode] = useState<number>(() =>
    readStorageNumber(dismissKey, 0)
  );

  const [remoteRelease, setRemoteRelease] = useState<AppReleaseManifest | null>(null);
  const [hasSwUpdate, setHasSwUpdate] = useState(false);
  const [checking, setChecking] = useState(false);
  const [applyingWebUpdate, setApplyingWebUpdate] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const checkServiceWorkerUpdate = useCallback(async (): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return false;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return false;
      if (reg.waiting) {
        setHasSwUpdate(true);
        return true;
      }
      await reg.update().catch(() => {});
      if (reg.waiting) {
        setHasSwUpdate(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const checkNow = useCallback(async () => {
    setChecking(true);
    try {
      const [cloudRes, ghRes] = await Promise.allSettled([
        fetchPublicApkReleaseCloud(),
        fetchGitHubLatestApkRelease(),
      ]);
      const cloudManifest = cloudRes.status === 'fulfilled' ? cloudRes.value : null;
      const ghManifest = ghRes.status === 'fulfilled' ? ghRes.value : null;
      const best = pickNewerApkRelease(cloudManifest, ghManifest);
      setRemoteRelease(best);
      await checkServiceWorkerUpdate();
      setLastCheckedAt(new Date().toISOString());
      return best;
    } finally {
      setChecking(false);
    }
  }, [checkServiceWorkerUpdate]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let unbindSw: (() => void) | undefined;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (!reg) return;
        if (reg.waiting) setHasSwUpdate(true);
        const onUpdateFound = () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              setHasSwUpdate(true);
            }
          });
        };
        reg.addEventListener('updatefound', onUpdateFound);
        unbindSw = () => reg.removeEventListener('updatefound', onUpdateFound);
      }).catch(() => {});
    }

    const timer = window.setTimeout(() => {
      checkNow().catch(() => {});
    }, 1500);

    return () => {
      window.clearTimeout(timer);
      if (unbindSw) unbindSw();
    };
  }, [checkNow]);

  const applyWebUpdate = useCallback(async () => {
    setApplyingWebUpdate(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        } else if (reg) {
          await reg.update().catch(() => {});
        }
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.includes('workbox') || k.includes('kajapos'))
            .map((k) => caches.delete(k))
        );
      }
    } catch {
      // ignore cleanup errors and reload anyway
    }
    window.location.reload();
  }, []);

  const markInstalledVersion = useCallback(
    (versionCode: number, versionName: string) => {
      setInstalledVersionCode(versionCode);
      setInstalledVersionName(versionName);
      setDismissedVersionCode(versionCode);
      try {
        localStorage.setItem(codeKey, String(versionCode));
        localStorage.setItem(nameKey, versionName);
        localStorage.setItem(dismissKey, String(versionCode));
      } catch {
        // ignore storage errors
      }
    },
    [codeKey, nameKey, dismissKey]
  );

  const dismissBanner = useCallback(() => {
    const code = remoteRelease?.versionCode || installedVersionCode;
    setDismissedVersionCode(code);
    try {
      localStorage.setItem(dismissKey, String(code));
    } catch {
      // ignore storage errors
    }
  }, [dismissKey, installedVersionCode, remoteRelease]);

  const hasApkUpdate = hasApkUpdateAvailable(installedVersionCode, remoteRelease);
  const showBanner =
    hasSwUpdate ||
    (hasApkUpdate && Boolean(remoteRelease && remoteRelease.versionCode > dismissedVersionCode));
  const apkDownloadUrl = resolveApkDownloadUrlForRole(role, remoteRelease);

  return {
    installedVersionCode,
    installedVersionName,
    remoteRelease,
    hasApkUpdate,
    hasSwUpdate,
    showBanner,
    checking,
    applyingWebUpdate,
    lastCheckedAt,
    apkDownloadUrl,
    checkNow,
    applyWebUpdate,
    markInstalledVersion,
    dismissBanner,
  };
}
