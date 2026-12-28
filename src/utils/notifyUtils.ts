export function playSoftNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.38);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio context autoplay errors
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export interface RealNotificationOptions {
  tag?: string;
  url?: string;
  icon?: string;
  badge?: string;
}

export function sendBrowserNotification(
  title: string,
  body: string,
  tagOrOptions?: string | RealNotificationOptions
): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const baseUrl =
    (typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL
      : undefined) || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const opts: RealNotificationOptions =
    typeof tagOrOptions === 'string' ? { tag: tagOrOptions } : tagOrOptions || {};
  const resolveAsset = (path: string) =>
    path.startsWith('/') && normalizedBase !== '/' && !path.startsWith(normalizedBase)
      ? `${normalizedBase}${path.slice(1)}`
      : path;
  const icon = resolveAsset(opts.icon || '/pwa-192x192.png');
  const badge = resolveAsset(opts.badge || icon);
  const targetUrl = resolveAsset(opts.url || '/');

  const showFallback = () => {
    try {
      const n = new Notification(title, {
        body,
        tag: opts.tag,
        icon,
      });
      n.onclick = () => {
        try {
          window.focus();
          if (opts.url && typeof window.location !== 'undefined') {
            window.location.href = targetUrl;
          }
        } catch {
          // ignore navigation error
        }
        n.close();
      };
    } catch {
      // Ignore environments that restrict direct Notification constructor
    }
  };

  if ('serviceWorker' in navigator) {
    const resolveRegistration = async (): Promise<ServiceWorkerRegistration | undefined> => {
      try {
        const direct = await navigator.serviceWorker.getRegistration();
        if (direct && typeof direct.showNotification === 'function') return direct;
      } catch {
        // continue to ready race
      }
      try {
        const readyReg = await Promise.race<ServiceWorkerRegistration | undefined>([
          navigator.serviceWorker.ready,
          new Promise<undefined>((resolve) => window.setTimeout(() => resolve(undefined), 1500)),
        ]);
        if (readyReg && typeof readyReg.showNotification === 'function') return readyReg;
      } catch {
        // ignore ready error
      }
      return undefined;
    };

    resolveRegistration()
      .then((reg) => {
        if (reg) {
          const swOptions = {
            body,
            tag: opts.tag,
            icon,
            badge,
            vibrate: [180, 90, 180],
            renotify: true,
            data: { url: targetUrl },
          } as NotificationOptions;
          return reg.showNotification(title, swOptions);
        }
        showFallback();
        return undefined;
      })
      .catch(() => {
        showFallback();
      });
    return;
  }

  showFallback();
}
