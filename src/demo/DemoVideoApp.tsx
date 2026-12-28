import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getSceneIndexAtTime,
  getSceneStartTime,
  PROMO_SCENES,
  renderPromoFrame,
  TOTAL_PROMO_DURATION,
} from './promoScenes';

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function DemoVideoApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);
  const spokenSceneRef = useRef<number>(-1);

  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPitch, setCopiedPitch] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportDone, setExportDone] = useState(false);

  const activeSceneIdx = useMemo(() => getSceneIndexAtTime(elapsed), [elapsed]);
  const activeScene = PROMO_SCENES[activeSceneIdx];

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://kajapos.ai.studio/demo.html';
    return `${window.location.origin}/demo.html`;
  }, []);

  const salesPitch = useMemo(
    () =>
      `Hola. Te presento KajaPOS, el sistema de punto de venta para celular, tablet y computadora.\n\n` +
      `• Entra con tu @usuario (1 Admin + hasta 4 cajeros, sin correo y contraseña opcional).\n` +
      `• La sesión se mantiene iniciada para que no tengas que entrar cada vez.\n` +
      `• Sube fotos a tus productos y comparte tu catálogo por WhatsApp.\n` +
      `• Cobra de contado o a crédito, haz cortes de caja protegidos y envía tickets de 58mm/80mm.\n\n` +
      `Mira el video rápido de cómo funciona aquí:\n${shareUrl}`,
    [shareUrl]
  );

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakScene = useCallback(
    (sceneIdx: number) => {
      if (!voiceEnabled) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const scene = PROMO_SCENES[sceneIdx];
      if (!scene) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(scene.narration);
      utter.lang = 'es-MX';
      utter.rate = 1.03;
      const voices = window.speechSynthesis.getVoices();
      const esVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('es-mx')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('es'));
      if (esVoice) utter.voice = esVoice;
      window.speechSynthesis.speak(utter);
    },
    [voiceEnabled]
  );

  const drawCurrent = useCallback((timeSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderPromoFrame(ctx, CANVAS_WIDTH, CANVAS_HEIGHT, timeSec);
  }, []);

  // Draw initial frame once webfonts load (and immediately before)
  useEffect(() => {
    drawCurrent(0);
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => {
        drawCurrent(elapsedRef.current);
      });
    }
    return () => {
      stopSpeech();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [drawCurrent, stopSpeech]);

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying || isExporting) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      return;
    }

    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      const next = elapsedRef.current + dt;

      if (next >= TOTAL_PROMO_DURATION) {
        elapsedRef.current = TOTAL_PROMO_DURATION;
        setElapsed(TOTAL_PROMO_DURATION);
        drawCurrent(TOTAL_PROMO_DURATION - 0.01);
        setIsPlaying(false);
        stopSpeech();
        return;
      }

      elapsedRef.current = next;
      setElapsed(next);
      drawCurrent(next);

      const sIdx = getSceneIndexAtTime(next);
      if (sIdx !== spokenSceneRef.current) {
        spokenSceneRef.current = sIdx;
        speakScene(sIdx);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, isExporting, drawCurrent, speakScene, stopSpeech]);

  const handleTogglePlay = () => {
    if (isExporting) return;
    if (isPlaying) {
      setIsPlaying(false);
      stopSpeech();
      return;
    }
    if (elapsedRef.current >= TOTAL_PROMO_DURATION - 0.05) {
      elapsedRef.current = 0;
      setElapsed(0);
      spokenSceneRef.current = -1;
    }
    const curIdx = getSceneIndexAtTime(elapsedRef.current);
    spokenSceneRef.current = curIdx;
    speakScene(curIdx);
    setIsPlaying(true);
  };

  const jumpToTime = (sec: number, autoPlay = isPlaying) => {
    if (isExporting) return;
    const clamped = Math.max(0, Math.min(TOTAL_PROMO_DURATION - 0.05, sec));
    elapsedRef.current = clamped;
    setElapsed(clamped);
    drawCurrent(clamped);
    const sIdx = getSceneIndexAtTime(clamped);
    spokenSceneRef.current = sIdx;
    if (autoPlay) {
      speakScene(sIdx);
      setIsPlaying(true);
    } else {
      stopSpeech();
    }
  };

  const handleRestart = () => {
    jumpToTime(0, true);
  };

  const handlePrev = () => {
    const target = Math.max(0, activeSceneIdx - 1);
    jumpToTime(getSceneStartTime(target));
  };

  const handleNext = () => {
    const target = Math.min(PROMO_SCENES.length - 1, activeSceneIdx + 1);
    jumpToTime(getSceneStartTime(target));
  };

  const handleToggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) stopSpeech();
      return next;
    });
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  const handleCopyPitch = () => {
    navigator.clipboard?.writeText(salesPitch).then(() => {
      setCopiedPitch(true);
      setTimeout(() => setCopiedPitch(false), 1800);
    });
  };

  const handleExportWebm = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setExportError(null);
    setExportDone(false);
    setIsPlaying(false);
    stopSpeech();

    if (typeof MediaRecorder === 'undefined' || !('captureStream' in canvas)) {
      setExportError(
        'Tu navegador no permite exportar video directo. Usa Chrome o Edge en computadora, o comparte el enlace por WhatsApp.'
      );
      return;
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    try {
      setIsExporting(true);
      setExportProgress(0);
      elapsedRef.current = 0;
      setElapsed(0);
      drawCurrent(0);

      const stream = canvas.captureStream(30);
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 })
        : new MediaRecorder(stream);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const finished = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
        };
      });

      recorder.start();

      // Render full timeline at 2x speed so export takes ~23s while remaining smooth at 30fps
      const exportDurationRealMs = (TOTAL_PROMO_DURATION / 1.5) * 1000;
      const startMs = performance.now();

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const frac = Math.min(1, (now - startMs) / exportDurationRealMs);
          const simSec = frac * TOTAL_PROMO_DURATION;
          elapsedRef.current = simSec;
          drawCurrent(simSec);
          setExportProgress(Math.round(frac * 100));
          setElapsed(simSec);

          if (frac < 1) {
            requestAnimationFrame(step);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const blob = await finished;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kajapos-presentacion.webm';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportDone(true);
      setExportProgress(100);
    } catch (err) {
      console.error(err);
      setExportError('No se pudo generar el archivo de video. Intenta nuevamente en Chrome o Edge.');
    } finally {
      setIsExporting(false);
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(salesPitch)}`;

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#111827] flex flex-col">
      {/* 3-zone Top Bar Contract */}
      <header className="w-full border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="/"
            className="text-xl font-bold tracking-tight text-[#111827] font-display whitespace-nowrap shrink-0"
          >
            KajaPOS
          </a>

          <nav aria-label="Navegación" className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475467]">
            <a href="#video" className="hover:text-[#111827] hover:underline whitespace-nowrap shrink-0">
              Video
            </a>
            <a href="#como-se-usa" className="hover:text-[#111827] hover:underline whitespace-nowrap shrink-0">
              Cómo se usa
            </a>
            <a href="#compartir" className="hover:text-[#111827] hover:underline whitespace-nowrap shrink-0">
              Mensaje de venta
            </a>
            <a href="/catalogo.html" className="hover:text-[#111827] hover:underline whitespace-nowrap shrink-0">
              Catálogo
            </a>
          </nav>

          <a
            href="/?autostart=1"
            className="rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D645E] transition-colors whitespace-nowrap shrink-0"
          >
            Abrir caja demo
          </a>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-10 space-y-14">
        {/* Hero Header + Interactive Video Stage */}
        <section id="video" className="space-y-6">
          <div className="max-w-3xl">
            <p className="text-sm font-medium text-[#0F766E]">
              Presentación para clientes potenciales · {Math.round(TOTAL_PROMO_DURATION)} segundos
            </p>
            <h1 className="mt-2 text-3xl sm:text-5xl font-bold tracking-tight text-[#111827] leading-[1.1] text-balance font-display">
              Mira qué hace KajaPOS y cómo se usa paso a paso
            </h1>
            <p className="mt-3 text-base text-[#475467] leading-relaxed">
              Reproduce la presentación animada con voz en español, compártela por WhatsApp o descárgala como archivo de video para enviarla a tus prospectos.
            </p>
          </div>

          {/* 16:9 Cinema Stage */}
          <div className="overflow-hidden rounded-2xl border border-[#1E293B] bg-[#0F172A]">
            <div className="relative aspect-video w-full bg-[#0F172A]">
              <canvas
                ref={canvasRef}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                onClick={handleTogglePlay}
                className="h-full w-full cursor-pointer block"
                aria-label="Video animado de presentación de KajaPOS"
              />

              {!isPlaying && !isExporting && (
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label="Reproducir presentación"
                  className="absolute inset-0 flex items-center justify-center bg-[#0F172A]/25 transition-opacity hover:bg-[#0F172A]/15"
                >
                  <span className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-[#0F766E] text-white transition-transform hover:scale-105">
                    <Play className="h-7 w-7 sm:h-8 sm:w-8 translate-x-0.5" />
                  </span>
                </button>
              )}

              {isExporting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F172A]/80 px-6 text-center text-white">
                  <p className="text-lg font-semibold font-display">
                    Generando video descargable ({exportProgress}%)
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    No cierres esta pestaña mientras se graba el archivo .webm
                  </p>
                  <div className="mt-4 h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-700">
                    <div
                      className="h-full bg-[#14B8A6] transition-all"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Player Control Bar */}
            <div className="border-t border-slate-800 bg-[#0B1220] px-4 py-3 text-slate-200 space-y-3">
              {/* Scrub Timeline */}
              <div className="flex items-center gap-3">
                <span className="w-10 text-xs font-mono tabular-nums text-slate-400">
                  {formatTime(elapsed)}
                </span>
                <input
                  type="range"
                  aria-label="Posición del video"
                  min={0}
                  max={TOTAL_PROMO_DURATION}
                  step={0.1}
                  value={elapsed}
                  disabled={isExporting}
                  onChange={(e) => jumpToTime(Number(e.target.value), false)}
                  className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-slate-700 accent-[#14B8A6]"
                />
                <span className="w-10 text-right text-xs font-mono tabular-nums text-slate-400">
                  {formatTime(TOTAL_PROMO_DURATION)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={isExporting}
                    aria-label="Escena anterior"
                    className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    disabled={isExporting}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D645E] disabled:opacity-40 whitespace-nowrap"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{isPlaying ? 'Pausar' : 'Reproducir'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={isExporting}
                    aria-label="Siguiente escena"
                    className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    disabled={isExporting}
                    aria-label="Reiniciar video"
                    className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline text-xs text-slate-400">
                    {activeScene.indexLabel} · {activeScene.shortLabel}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                  >
                    {voiceEnabled ? <Volume2 className="h-3.5 w-3.5 text-teal-400" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
                    <span>{voiceEnabled ? 'Voz activa' : 'Silenciado'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Scene Chapters */}
          <div className="flex flex-wrap items-center gap-1.5">
            {PROMO_SCENES.map((scene, idx) => {
              const active = idx === activeSceneIdx;
              return (
                <button
                  key={scene.id}
                  type="button"
                  disabled={isExporting}
                  onClick={() => jumpToTime(getSceneStartTime(idx), isPlaying)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-[#E4E7EC] bg-white text-[#475467] hover:bg-[#F9FAFB] hover:text-[#111827]'
                  }`}
                >
                  {scene.indexLabel === 'Inicio' ? 'Inicio' : `${scene.indexLabel}. ${scene.shortLabel}`}
                </button>
              );
            })}
          </div>

          {/* Primary Actions: Download real video + Share WhatsApp + Copy Link */}
          <div className="flex flex-wrap items-center gap-3 border-t border-[#E4E7EC] pt-6">
            <button
              type="button"
              onClick={handleExportWebm}
              disabled={isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D645E] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>{isExporting ? `Exportando ${exportProgress}%...` : 'Descargar video (.webm)'}</span>
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Enviar por WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D0D5DD] bg-white px-4 py-2.5 text-sm font-semibold text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
            >
              {copiedLink ? <Check className="h-4 w-4 text-[#15803D]" /> : <Copy className="h-4 w-4" />}
              <span>{copiedLink ? 'Enlace copiado' : 'Copiar enlace'}</span>
            </button>
          </div>

          {exportDone && (
            <p role="status" className="text-sm font-medium text-[#15803D]">
              Listo: se descargó el archivo <span className="font-mono">kajapos-presentacion.webm</span>. Ya puedes adjuntarlo en WhatsApp o correo.
            </p>
          )}
          {exportError && (
            <p role="alert" className="text-sm font-medium text-[#B91C1C]">
              {exportError}
            </p>
          )}
        </section>

        {/* How It Works in 4 Editorial Steps */}
        <section id="como-se-usa" className="border-t border-[#E4E7EC] pt-12 space-y-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] font-display text-balance">
              Cómo se usa KajaPOS en 4 pasos
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#475467]">
              Diseñado para que cualquier negocio empiece a cobrar en minutos, sin capacitación larga ni equipos costosos.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
            <article className="border-t border-[#E4E7EC] pt-5">
              <p className="text-xs font-mono font-medium text-[#0F766E]">01</p>
              <h3 className="mt-2 text-lg font-semibold text-[#111827] font-display">
                Entra con tu @usuario y arma tu equipo
              </h3>
              <p className="mt-1.5 text-sm text-[#475467] leading-relaxed">
                Accede con tu usuario de negocio y código de acceso. Tu cuenta es Admin y puedes crear hasta 4 cajeros sin correo y con contraseña opcional; la sesión se mantiene abierta siempre.
              </p>
            </article>

            <article className="border-t border-[#E4E7EC] pt-5">
              <p className="text-xs font-mono font-medium text-[#0F766E]">02</p>
              <h3 className="mt-2 text-lg font-semibold text-[#111827] font-display">
                Sube fotos y activa tu catálogo en línea
              </h3>
              <p className="mt-1.5 text-sm text-[#475467] leading-relaxed">
                Carga hasta 5 imágenes por producto desde tu celular o PC, personaliza logo y colores, y comparte tu catálogo o enlace directo a Caja.
              </p>
            </article>

            <article className="border-t border-[#E4E7EC] pt-5">
              <p className="text-xs font-mono font-medium text-[#0F766E]">03</p>
              <h3 className="mt-2 text-lg font-semibold text-[#111827] font-display">
                Cobra con cada cajero o vende a crédito
              </h3>
              <p className="mt-1.5 text-sm text-[#475467] leading-relaxed">
                Cada cajero entra a Caja con su usuario y desbloquea Ventas en automático. Acepta efectivo, terminal, SPEI, Stripe o Mercado Pago, o arma planes de crédito con abonos.
              </p>
            </article>

            <article className="border-t border-[#E4E7EC] pt-5">
              <p className="text-xs font-mono font-medium text-[#0F766E]">04</p>
              <h3 className="mt-2 text-lg font-semibold text-[#111827] font-display">
                Haz cortes de caja y manda tickets por WhatsApp
              </h3>
              <p className="mt-1.5 text-sm text-[#475467] leading-relaxed">
                Revisa ventas y cierra turno con efectivo esperado, contado y diferencia exacta. Imprime tickets térmicos de 58mm u 80mm o mándalos al WhatsApp del cliente con un toque.
              </p>
            </article>
          </div>
        </section>

        {/* Copy-Ready WhatsApp Pitch for Clients */}
        <section id="compartir" className="border-t border-[#E4E7EC] pt-12">
          <div className="rounded-xl border border-[#E4E7EC] bg-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="space-y-2 flex-1 min-w-0">
              <h2 className="text-xl font-bold text-[#111827] font-display">
                Mensaje listo para enviar a clientes potenciales
              </h2>
              <p className="text-sm text-[#475467]">
                Copia este texto y pégalo en WhatsApp, Messenger o correo junto con el enlace de la presentación.
              </p>
              <pre className="mt-4 whitespace-pre-wrap rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] p-4 font-sans text-sm text-[#1F2937] leading-relaxed">
                {salesPitch}
              </pre>
            </div>

            <div className="flex flex-col gap-2.5 lg:w-56 shrink-0">
              <button
                type="button"
                onClick={handleCopyPitch}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1F2937] whitespace-nowrap"
              >
                {copiedPitch ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                <span>{copiedPitch ? 'Mensaje copiado' : 'Copiar mensaje'}</span>
              </button>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#D0D5DD] bg-white px-4 py-2.5 text-sm font-semibold text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
              >
                <MessageCircle className="h-4 w-4 text-[#15803D]" />
                <span>Abrir WhatsApp</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E4E7EC] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-[#667085]">
          <span>KajaPOS · Punto de venta web multi-empresa</span>
          <div className="flex items-center gap-5">
            <a href="/" className="hover:text-[#111827] hover:underline whitespace-nowrap">
              Inicio
            </a>
            <a href="/catalogo.html" className="hover:text-[#111827] hover:underline whitespace-nowrap">
              Catálogo
            </a>
            <a href="/?autostart=1" className="hover:text-[#111827] hover:underline whitespace-nowrap">
              Probar demo
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
