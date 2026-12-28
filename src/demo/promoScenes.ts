export interface PromoScene {
  id: string;
  indexLabel: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  narration: string;
  durationSec: number;
  accent: string;
  highlights: string[];
}

export const PROMO_SCENES: PromoScene[] = [
  {
    id: 'intro',
    indexLabel: 'Inicio',
    shortLabel: 'Qué es KajaPOS',
    title: 'Tu negocio completo en cualquier pantalla',
    subtitle: 'Punto de venta web para Android, iPhone y computadora. Sin instalar programas pesados.',
    narration:
      'Conoce KajaPOS. Cobra rápido con fotos en tus productos, lleva créditos, haz cortes de caja y manda tickets por WhatsApp desde cualquier celular, tablet o computadora.',
    durationSec: 7.5,
    accent: '#0F766E',
    highlights: ['Fotos en productos', 'Cortes de caja', 'Sesión siempre iniciada'],
  },
  {
    id: 'access',
    indexLabel: '01',
    shortLabel: 'Acceso y equipo',
    title: 'Tu usuario Admin y hasta 4 cajeros sin correo',
    subtitle: 'Entra una vez con tu @usuario y código de acceso. La sesión se queda iniciada siempre.',
    narration:
      'Paso uno: entra con tu usuario de negocio y tu código de acceso. Tu cuenta es Admin y puedes crear hasta cuatro cajeros sin pedir correo y con contraseña opcional. Además, la sesión permanece abierta aunque recargues.',
    durationSec: 8.5,
    accent: '#0F766E',
    highlights: ['1 Admin + 4 cajeros', 'Sin correo electrónico', 'Contraseña opcional'],
  },
  {
    id: 'pos',
    indexLabel: '02',
    shortLabel: 'Cobro en caja',
    title: 'Cobra en segundos con cada cajero identificado',
    subtitle: 'Visualiza fotos reales de tus productos, aplica descuentos o IVA y calcula el cambio exacto.',
    narration:
      'Paso dos: cada cajero entra a Caja con su usuario y al hacerlo también desbloquea Ventas. Agrega productos con su foto, cobra en efectivo, tarjeta, transferencia o crédito y calcula el cambio al instante.',
    durationSec: 8.5,
    accent: '#0F766E',
    highlights: ['Fotos en cada producto', 'Cambio automático', 'Cambio rápido de cajero'],
  },
  {
    id: 'inventory',
    indexLabel: '03',
    shortLabel: 'Inventario y fotos',
    title: 'Sube fotos y comparte tu catálogo por WhatsApp',
    subtitle: 'Carga imágenes desde tu celular o PC, controla existencias y recibe pedidos en línea.',
    narration:
      'Paso tres: sube fotos a tus productos desde el celular o la computadora. KajaPOS descuenta existencias en cada venta, avisa de stock bajo y genera tu catálogo en línea listo para WhatsApp.',
    durationSec: 8,
    accent: '#0D9488',
    highlights: ['Imágenes desde galería o URL', 'Alertas de stock bajo', 'Catálogo público'],
  },
  {
    id: 'credits',
    indexLabel: '04',
    shortLabel: 'Créditos y abonos',
    title: 'Planes de crédito claros y abonos al instante',
    subtitle: 'Programa pagos semanales, quincenales o mensuales con saldo actualizado por cliente.',
    narration:
      'Paso cuatro: vende a crédito sin perder el control. Configura enganche, interés y pagos semanales, quincenales o mensuales. Cada abono actualiza el saldo del cliente al instante.',
    durationSec: 7.5,
    accent: '#0F766E',
    highlights: ['Enganche e interés opcional', 'Saldo automático', 'Stripe, Mercado Pago y SPEI'],
  },
  {
    id: 'closures',
    indexLabel: '05',
    shortLabel: 'Corte de caja',
    title: 'Ventas protegidas y corte de caja exacto',
    subtitle: 'Cada cierre queda ligado al usuario con efectivo esperado, contado y diferencia real.',
    narration:
      'Paso cinco: consulta el registro de ventas y haz cortes de caja con acceso por usuario y contraseña opcional. Revisa efectivo esperado, contado, sobrantes o faltantes e historial completo.',
    durationSec: 8.5,
    accent: '#0F766E',
    highlights: ['Acceso por usuario', 'Efectivo vs. contado', 'Historial de cierres'],
  },
  {
    id: 'tickets',
    indexLabel: '06',
    shortLabel: 'Tickets y WhatsApp',
    title: 'Tickets térmicos y envío directo por WhatsApp',
    subtitle: 'Personaliza encabezado, dirección y garantía en formato de 58mm u 80mm.',
    narration:
      'Y para cerrar cada venta, imprime tickets térmicos de 58 u 80 milímetros o mándalos al WhatsApp de tu cliente con un toque. Pide tu usuario y empieza hoy con KajaPOS.',
    durationSec: 7.5,
    accent: '#15803D',
    highlights: ['Impresión 58mm y 80mm', 'Envío por WhatsApp', 'Comprobantes de abono'],
  },
];

export const TOTAL_PROMO_DURATION = PROMO_SCENES.reduce((sum, s) => sum + s.durationSec, 0);

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
) {
  const words = text.split(' ');
  let line = '';
  let lineIdx = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y + lineIdx * lineHeight);
      line = words[i];
      lineIdx++;
      if (lineIdx >= maxLines - 1) {
        const rest = [line, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (ctx.measureText(clipped).width > maxWidth && clipped.length > 3) {
          clipped = clipped.slice(0, -1);
        }
        if (clipped !== rest) clipped = `${clipped.trim()}…`;
        ctx.fillText(clipped, x, y + lineIdx * lineHeight);
        return;
      }
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, y + lineIdx * lineHeight);
}

/** Draws a crisp miniature illustrated product photo thumbnail inside a rounded box. */
function drawProductThumb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bgTop: string,
  bgBot: string,
  tag: string,
  accent: string
) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 8);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, bgTop);
  g.addColorStop(1, bgBot);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();

  // Subtle decorative studio circles simulating a product shot
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.arc(x + w * 0.82, y + h * 0.24, Math.min(w, h) * 0.36, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = accent;
  roundRectPath(ctx, x + w * 0.3, y + h * 0.2, w * 0.4, h * 0.6, 5);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.textAlign = 'center';
  ctx.font = `700 ${Math.max(9, Math.round(Math.min(w, h) * 0.26))}px "IBM Plex Mono", monospace`;
  ctx.fillText(tag, x + w / 2, y + h * 0.59);
  ctx.restore();
}

function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, sceneIdx: number, localT: number) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0B1220');
  grad.addColorStop(0.58, '#0F172A');
  grad.addColorStop(1, '#11222A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
  const gap = 42;
  for (let gx = 28; gx < w; gx += gap) {
    for (let gy = 28; gy < h - 88; gy += gap) {
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  const cx = w * (0.72 + Math.sin(localT * 0.6 + sceneIdx) * 0.05);
  const cy = h * (0.42 + Math.cos(localT * 0.5 + sceneIdx) * 0.04);
  const rad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 480);
  rad.addColorStop(0, 'rgba(20, 184, 166, 0.22)');
  rad.addColorStop(0.6, 'rgba(15, 118, 110, 0.08)');
  rad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);
}

function drawSceneVisualIntro(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: number) {
  const enter = easeOutBack(Math.min(1, p * 2.2));
  const floatY = Math.sin(p * Math.PI * 2) * 5;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + floatY);
  ctx.scale(0.88 + 0.12 * enter, 0.88 + 0.12 * enter);
  ctx.globalAlpha = easeOutCubic(Math.min(1, p * 3));

  const cardW = 470;
  const cardH = 304;
  roundRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.stroke();

  roundRectPath(ctx, -cardW / 2 + 18, -cardH / 2 + 18, 108, 18, 9);
  ctx.fillStyle = '#0F766E';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Sesión activa', -cardW / 2 + 34, -cardH / 2 + 30);

  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';
  ctx.font = '600 10px "IBM Plex Mono", monospace';
  ctx.fillText('@tiendanorte · Admin', cardW / 2 - 20, -cardH / 2 + 30);
  ctx.textAlign = 'left';

  const metrics = [
    { label: 'Ventas hoy', value: '$14,820', color: '#0F172A' },
    { label: 'Corte turno', value: 'Cuadrado', color: '#15803D' },
    { label: 'Créditos', value: '$6,400', color: '#B45309' },
  ];
  metrics.forEach((m, i) => {
    const mx = -cardW / 2 + 18 + i * 149;
    const my = -cardH / 2 + 54;
    roundRectPath(ctx, mx, my, 136, 74, 10);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '500 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(m.label, mx + 12, my + 24);
    ctx.fillStyle = m.color;
    ctx.font = i === 1 ? '700 17px "Plus Jakarta Sans", sans-serif' : '700 22px "IBM Plex Mono", monospace';
    ctx.fillText(m.value, mx + 12, my + 55);
  });

  const chartBaseY = cardH / 2 - 34;
  const heights = [48, 76, 62, 108, 92, 128, 114];
  heights.forEach((bh, idx) => {
    const growth = easeOutCubic(Math.min(1, p * 2.4 - idx * 0.08));
    const curH = bh * growth;
    const bx = -cardW / 2 + 34 + idx * 59;
    roundRectPath(ctx, bx, chartBaseY - curH, 36, Math.max(4, curH), 6);
    ctx.fillStyle = idx === 5 ? '#0F766E' : '#CBD5E1';
    ctx.fill();
  });

  ctx.restore();

  const phoneEnter = easeOutBack(Math.max(0, Math.min(1, (p - 0.14) * 2.4)));
  ctx.save();
  ctx.translate(x + w - 92, y + h - 108 - floatY * 0.8);
  ctx.scale(0.8 + 0.2 * phoneEnter, 0.8 + 0.2 * phoneEnter);
  ctx.globalAlpha = easeOutCubic(Math.max(0, Math.min(1, (p - 0.12) * 3)));

  roundRectPath(ctx, -68, -112, 136, 224, 22);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.stroke();

  roundRectPath(ctx, -58, -98, 116, 196, 15);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.fillStyle = '#0F766E';
  roundRectPath(ctx, -46, -82, 92, 42, 8);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 13px "IBM Plex Mono", monospace';
  ctx.fillText('$845.00', -30, -56);

  drawProductThumb(ctx, -46, -28, 42, 34, '#CCFBF1', '#99F6E4', 'CF', '#0F766E');
  drawProductThumb(ctx, 4, -28, 42, 34, '#FEF3C7', '#FDE68A', 'AZ', '#D97706');
  roundRectPath(ctx, -46, 18, 92, 18, 5);
  ctx.fillStyle = '#F1F5F9';
  ctx.fill();
  roundRectPath(ctx, -46, 42, 92, 18, 5);
  ctx.fillStyle = '#F1F5F9';
  ctx.fill();
  roundRectPath(ctx, -46, 68, 92, 22, 6);
  ctx.fillStyle = '#111827';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Enviar ticket', -28, 82);

  ctx.restore();
}

function drawSceneVisualAccess(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: number) {
  const cardX = x + 30;
  const cardY = y + 32;
  const cardW = w - 60;
  const cardH = h - 64;

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Left: 2-step client login mockup
  const lx = cardX + 22;
  const ly = cardY + 24;
  const lw = 250;
  const lh = cardH - 48;
  roundRectPath(ctx, lx, ly, lw, lh, 12);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 14px "Bricolage Grotesque", sans-serif';
  ctx.fillText('Acceso en 2 pasos', lx + 16, ly + 28);

  // Step 1: @usuario
  ctx.fillStyle = '#64748B';
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('1. Usuario de tu negocio', lx + 16, ly + 56);
  roundRectPath(ctx, lx + 16, ly + 64, lw - 32, 36, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = p < 0.35 ? '#0F766E' : '#CBD5E1';
  ctx.lineWidth = p < 0.35 ? 2 : 1;
  ctx.stroke();
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText('@tiendanorte', lx + 28, ly + 87);

  // Step 2: clave
  const showStep2 = easeOutCubic(Math.max(0, Math.min(1, (p - 0.16) * 3)));
  ctx.save();
  ctx.globalAlpha = showStep2;
  ctx.fillStyle = '#64748B';
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('2. Código de acceso', lx + 16, ly + 124);
  roundRectPath(ctx, lx + 16, ly + 132, lw - 32, 36, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = p >= 0.35 ? '#0F766E' : '#CBD5E1';
  ctx.lineWidth = p >= 0.35 ? 2 : 1;
  ctx.stroke();
  ctx.fillStyle = '#0F766E';
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  ctx.fillText('KJ-7N4M-9X2P-4T8K', lx + 26, ly + 154);
  ctx.restore();

  // Persistent session badge
  const showPersist = easeOutCubic(Math.max(0, Math.min(1, (p - 0.35) * 3)));
  ctx.save();
  ctx.globalAlpha = showPersist;
  roundRectPath(ctx, lx + 16, ly + 190, lw - 32, 54, 10);
  ctx.fillStyle = '#F0FDF4';
  ctx.fill();
  ctx.strokeStyle = '#86EFAC';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#15803D';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Sesión guardada', lx + 28, ly + 212);
  ctx.fillStyle = '#166534';
  ctx.font = '400 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Sigue iniciada al recargar', lx + 28, ly + 230);
  ctx.restore();

  roundRectPath(ctx, lx + 16, ly + lh - 48, lw - 32, 34, 8);
  ctx.fillStyle = '#0F766E';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Entrar a KajaPOS', lx + lw / 2, ly + lh - 27);
  ctx.textAlign = 'left';

  // Right: 1 Admin + 4 cajeros list
  const rx = lx + lw + 22;
  const rw = cardW - (rx - cardX) - 22;
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 14px "Bricolage Grotesque", sans-serif';
  ctx.fillText('Tu equipo (1 Admin + 4 cajeros)', rx, cardY + 42);
  ctx.fillStyle = '#64748B';
  ctx.font = '400 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Sin correo · Contraseña opcional en cajeros', rx, cardY + 60);

  const team = [
    { user: '@admin', role: 'Admin', mode: 'Control total', bg: '#CCFBF1', color: '#0F766E' },
    { user: '@lucia', role: 'Cajero 1', mode: 'Con contraseña', bg: '#F1F5F9', color: '#334155' },
    { user: '@diego', role: 'Cajero 2', mode: 'Sin contraseña', bg: '#F0FDF4', color: '#15803D' },
    { user: '@sofia', role: 'Cajero 3', mode: 'Sin contraseña', bg: '#F0FDF4', color: '#15803D' },
    { user: '@carlos', role: 'Cajero 4', mode: 'Disponible', bg: '#F8FAFC', color: '#64748B' },
  ];

  team.forEach((m, i) => {
    const appear = easeOutCubic(Math.min(1, Math.max(0, (p - 0.1 - i * 0.08) * 3)));
    const my = cardY + 78 + i * 52;
    ctx.save();
    ctx.globalAlpha = appear;
    roundRectPath(ctx, rx, my, rw, 42, 9);
    ctx.fillStyle = m.bg;
    ctx.fill();
    ctx.strokeStyle = i === 0 ? '#5EEAD4' : '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 12px "IBM Plex Mono", monospace';
    ctx.fillText(m.user, rx + 12, my + 19);
    ctx.fillStyle = '#64748B';
    ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(m.role, rx + 12, my + 34);

    ctx.textAlign = 'right';
    ctx.fillStyle = m.color;
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(m.mode, rx + rw - 12, my + 25);
    ctx.textAlign = 'left';
    ctx.restore();
  });
}

function drawSceneVisualPOS(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: number) {
  const cardX = x + 30;
  const cardY = y + 32;
  const cardW = w - 60;
  const cardH = h - 64;

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Active cashier top strip inside POS
  roundRectPath(ctx, cardX + 20, cardY + 18, cardW - 40, 32, 8);
  ctx.fillStyle = '#F0FDFA';
  ctx.fill();
  ctx.strokeStyle = '#99F6E4';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#0F766E';
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Atiende en caja: @lucia', cardX + 32, cardY + 38);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Ventas desbloqueado · Cambiar cajero', cardX + cardW - 32, cardY + 38);
  ctx.textAlign = 'left';

  // Left: product tiles WITH photo thumbnails
  const products = [
    { name: 'Café grano 1kg', price: '$285.00', tag: 'CAFE', t1: '#FEF3C7', t2: '#FDE68A', ac: '#92400E' },
    { name: 'Azúcar 2kg', price: '$68.00', tag: 'AZUC', t1: '#E0F2FE', t2: '#BAE6FD', ac: '#0369A1' },
    { name: 'Aceite 900ml', price: '$54.00', tag: 'ACEI', t1: '#DCFCE7', t2: '#BBF7D0', ac: '#15803D' },
    { name: 'Leche entera', price: '$29.50', tag: 'LECH', t1: '#F1F5F9', t2: '#E2E8F0', ac: '#334155' },
  ];
  products.forEach((item, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const px = cardX + 20 + col * 144;
    const py = cardY + 64 + row * 128;
    const active = p > 0.14 + i * 0.14;
    roundRectPath(ctx, px, py, 132, 114, 12);
    ctx.fillStyle = active ? '#F0FDFA' : '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = active ? '#0F766E' : '#E2E8F0';
    ctx.lineWidth = active ? 2 : 1;
    ctx.stroke();

    drawProductThumb(ctx, px + 10, py + 10, 112, 52, item.t1, item.t2, item.tag, item.ac);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(item.name, px + 10, py + 82);
    ctx.fillStyle = '#0F766E';
    ctx.font = '700 14px "IBM Plex Mono", monospace';
    ctx.fillText(item.price, px + 10, py + 102);
  });

  // Right: live receipt cart
  const rx = cardX + 318;
  const ry = cardY + 64;
  const rw = cardW - 338;
  const rh = cardH - 84;
  roundRectPath(ctx, rx, ry, rw, rh, 12);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Resumen de cobro', rx + 16, ry + 26);

  const lines = [
    { qty: '1×', name: 'Café grano', val: '$285.00', threshold: 0.14 },
    { qty: '2×', name: 'Azúcar 2kg', val: '$136.00', threshold: 0.28 },
    { qty: '1×', name: 'Aceite 900ml', val: '$54.00', threshold: 0.42 },
  ];
  let rowIdx = 0;
  lines.forEach((ln) => {
    if (p < ln.threshold) return;
    const appear = easeOutCubic(Math.min(1, (p - ln.threshold) * 5));
    ctx.save();
    ctx.globalAlpha = appear;
    ctx.fillStyle = '#0F172A';
    ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${ln.qty} ${ln.name}`, rx + 16, ry + 56 + rowIdx * 24);
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(ln.val, rx + rw - 16, ry + 56 + rowIdx * 24);
    ctx.textAlign = 'left';
    ctx.restore();
    rowIdx++;
  });

  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(rx + 16, ry + 138);
  ctx.lineTo(rx + rw - 16, ry + 138);
  ctx.stroke();

  const totalShow = p < 0.14 ? 0 : p < 0.28 ? 285 : p < 0.42 ? 421 : 475;
  const iva = totalShow * 0.16;
  const grand = totalShow + iva;

  ctx.fillStyle = '#64748B';
  ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('IVA (16%)', rx + 16, ry + 158);
  ctx.textAlign = 'right';
  ctx.font = '500 11px "IBM Plex Mono", monospace';
  ctx.fillText(`$${iva.toFixed(2)}`, rx + rw - 16, ry + 158);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Total', rx + 16, ry + 186);
  ctx.textAlign = 'right';
  ctx.font = '700 20px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#0F766E';
  ctx.fillText(`$${grand.toFixed(2)}`, rx + rw - 16, ry + 188);
  ctx.textAlign = 'left';

  const paid = p > 0.62;
  roundRectPath(ctx, rx + 16, ry + rh - 48, rw - 32, 36, 10);
  ctx.fillStyle = paid ? '#15803D' : '#0F766E';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(paid ? 'Cobrado · Cambio $49.00' : 'Cobrar ahora', rx + rw / 2, ry + rh - 26);
  ctx.textAlign = 'left';
}

function drawSceneVisualInventory(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: number) {
  const cardX = x + 32;
  const cardY = y + 32;
  const cardW = w - 64;
  const cardH = h - 64;

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 16px "Bricolage Grotesque", sans-serif';
  ctx.fillText('Inventario con fotos y stock en tiempo real', cardX + 24, cardY + 38);

  const items = [
    { name: 'Taladro inalámbrico 20V', sku: 'TL-20V · Foto JPG', stock: 18, max: 24, color: '#0F766E', status: 'Disponible', t1: '#CCFBF1', t2: '#99F6E4', tag: 'TL' },
    { name: 'Juego de llaves 12 pzas', sku: 'LL-012 · Foto PNG', stock: 4, max: 20, color: '#D97706', status: 'Stock bajo', t1: '#FEF3C7', t2: '#FDE68A', tag: 'LL' },
    { name: 'Cinta métrica 5m Pro', sku: 'CM-050 · Foto URL', stock: 34, max: 40, color: '#0F766E', status: 'Disponible', t1: '#E0F2FE', t2: '#BAE6FD', tag: 'CM' },
    { name: 'Guantes de seguridad M', sku: 'GS-00M · Foto JPG', stock: 2, max: 18, color: '#DC2626', status: 'Por agotarse', t1: '#FEE2E2', t2: '#FECACA', tag: 'GS' },
  ];

  items.forEach((it, idx) => {
    const appear = easeOutCubic(Math.min(1, Math.max(0, (p - idx * 0.08) * 3)));
    const iy = cardY + 58 + idx * 62;
    ctx.save();
    ctx.globalAlpha = appear;

    roundRectPath(ctx, cardX + 24, iy, cardW - 48, 52, 10);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawProductThumb(ctx, cardX + 32, iy + 7, 38, 38, it.t1, it.t2, it.tag, it.color);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(it.name, cardX + 82, iy + 22);
    ctx.fillStyle = '#64748B';
    ctx.font = '500 11px "IBM Plex Mono", monospace';
    ctx.fillText(it.sku, cardX + 82, iy + 40);

    const bx = cardX + cardW - 196;
    roundRectPath(ctx, bx, iy + 26, 98, 7, 4);
    ctx.fillStyle = '#E2E8F0';
    ctx.fill();
    roundRectPath(ctx, bx, iy + 26, Math.max(6, (it.stock / it.max) * 98 * appear), 7, 4);
    ctx.fillStyle = it.color;
    ctx.fill();

    ctx.fillStyle = it.color;
    ctx.textAlign = 'right';
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${it.stock} pzas · ${it.status}`, cardX + cardW - 38, iy + 20);
    ctx.textAlign = 'left';
    ctx.restore();
  });

  const showBanner = easeOutCubic(Math.max(0, Math.min(1, (p - 0.35) * 3)));
  ctx.save();
  ctx.globalAlpha = showBanner;
  roundRectPath(ctx, cardX + 24, cardY + cardH - 54, cardW - 48, 36, 10);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.fillStyle = '#5EEAD4';
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillText('catalogo.html?negocio=tu-tienda', cardX + 40, cardY + cardH - 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'right';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Con fotos listo para WhatsApp', cardX + cardW - 40, cardY + cardH - 32);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawSceneVisualCredits(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: number) {
  const cardX = x + 36;
  const cardY = y + 36;
  const cardW = w - 72;
  const cardH = h - 72;

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 16px "Bricolage Grotesque", sans-serif';
  ctx.fillText('Plan de crédito · María González', cardX + 26, cardY + 38);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Frecuencia quincenal · 4 pagos · Enganche $600.00', cardX + 26, cardY + 58);

  const paidProgress = easeOutCubic(Math.min(1, Math.max(0, (p - 0.15) * 1.6)));
  const balance = Math.round(2400 - paidProgress * 1200);

  roundRectPath(ctx, cardX + 26, cardY + 76, cardW - 52, 72, 12);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Saldo pendiente', cardX + 44, cardY + 102);
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 28px "IBM Plex Mono", monospace';
  ctx.fillText(`$${balance.toLocaleString('es-MX')}.00`, cardX + 44, cardY + 134);

  const barX = cardX + cardW - 224;
  roundRectPath(ctx, barX, cardY + 114, 180, 12, 6);
  ctx.fillStyle = '#E2E8F0';
  ctx.fill();
  roundRectPath(ctx, barX, cardY + 114, 180 * (0.25 + paidProgress * 0.5), 12, 6);
  ctx.fillStyle = '#0F766E';
  ctx.fill();
  ctx.fillStyle = '#0F766E';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${Math.round((0.25 + paidProgress * 0.5) * 100)}% liquidado`, barX, cardY + 102);

  const cuotas = [
    { label: 'Pago 1 · 15 Mar', amount: '$600.00', done: true },
    { label: 'Pago 2 · 30 Mar', amount: '$600.00', done: p > 0.42 },
    { label: 'Pago 3 · 15 Abr', amount: '$600.00', done: p > 0.68 },
    { label: 'Pago 4 · 30 Abr', amount: '$600.00', done: false },
  ];
  cuotas.forEach((c, i) => {
    const cy = cardY + 168 + i * 38;
    roundRectPath(ctx, cardX + 26, cy, cardW - 52, 30, 8);
    ctx.fillStyle = c.done ? '#F0FDF4' : '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = c.done ? '#86EFAC' : '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(c.label, cardX + 40, cy + 19);
    ctx.textAlign = 'right';
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillStyle = c.done ? '#15803D' : '#475569';
    ctx.fillText(c.done ? `${c.amount} · Pagado` : c.amount, cardX + cardW - 40, cy + 19);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = '#64748B';
  ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Efectivo · Terminal · Stripe · Mercado Pago · Transferencia SPEI', cardX + 26, cardY + cardH - 18);
}

function drawSceneVisualClosures(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: number) {
  const cardX = x + 32;
  const cardY = y + 32;
  const cardW = w - 64;
  const cardH = h - 64;

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Header
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 16px "Bricolage Grotesque", sans-serif';
  ctx.fillText('Corte de caja · Turno vespertino', cardX + 24, cardY + 36);

  roundRectPath(ctx, cardX + cardW - 166, cardY + 18, 142, 26, 7);
  ctx.fillStyle = '#F0FDFA';
  ctx.fill();
  ctx.strokeStyle = '#99F6E4';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#0F766E';
  ctx.font = '600 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Responsable: @lucia', cardX + cardW - 95, cardY + 35);
  ctx.textAlign = 'left';

  // KPI summary row
  const boxW = (cardW - 72) / 3;
  const kpis = [
    { label: 'Esperado', val: '$4,850.00', bg: '#F8FAFC', fg: '#0F172A', bd: '#E2E8F0' },
    { label: 'Contado', val: p > 0.35 ? '$4,850.00' : '$4,500.00', bg: '#F8FAFC', fg: '#0F766E', bd: '#99F6E4' },
    { label: 'Diferencia', val: p > 0.35 ? '$0.00' : '-$350.00', bg: p > 0.35 ? '#F0FDF4' : '#FEF2F2', fg: p > 0.35 ? '#15803D' : '#B91C1C', bd: p > 0.35 ? '#86EFAC' : '#FCA5A5' },
  ];
  kpis.forEach((k, i) => {
    const kx = cardX + 24 + i * (boxW + 12);
    roundRectPath(ctx, kx, cardY + 58, boxW, 68, 10);
    ctx.fillStyle = k.bg;
    ctx.fill();
    ctx.strokeStyle = k.bd;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(k.label, kx + 12, cardY + 80);
    ctx.fillStyle = k.fg;
    ctx.font = '700 18px "IBM Plex Mono", monospace';
    ctx.fillText(k.val, kx + 12, cardY + 110);
  });

  // Payment breakdown bars
  ctx.fillStyle = '#475569';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Desglose del turno (18 tickets)', cardX + 24, cardY + 154);

  const methods = [
    { name: 'Efectivo', amount: '$3,120.00', frac: 0.64, color: '#0F766E' },
    { name: 'Tarjeta / Terminal', amount: '$1,180.00', frac: 0.24, color: '#0284C7' },
    { name: 'Transferencia SPEI', amount: '$550.00', frac: 0.12, color: '#6366F1' },
  ];
  methods.forEach((m, i) => {
    const my = cardY + 170 + i * 34;
    ctx.fillStyle = '#0F172A';
    ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(m.name, cardX + 24, my + 12);

    const bx = cardX + 168;
    const bw = cardW - 280;
    roundRectPath(ctx, bx, my + 4, bw, 9, 4);
    ctx.fillStyle = '#E2E8F0';
    ctx.fill();
    const fill = easeOutCubic(Math.min(1, Math.max(0, (p - i * 0.08) * 2.5)));
    roundRectPath(ctx, bx, my + 4, Math.max(8, bw * m.frac * fill), 9, 4);
    ctx.fillStyle = m.color;
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillText(m.amount, cardX + cardW - 24, my + 12);
    ctx.textAlign = 'left';
  });

  // Closure saved banner
  const done = p > 0.55;
  roundRectPath(ctx, cardX + 24, cardY + cardH - 58, cardW - 48, 40, 10);
  ctx.fillStyle = done ? '#15803D' : '#0F766E';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    done ? 'Corte #0024 guardado · Caja cuadrada ($0.00)' : 'Registrar corte de caja',
    cardX + cardW / 2,
    cardY + cardH - 33
  );
  ctx.textAlign = 'left';
}

function drawSceneVisualTickets(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: number) {
  const slide = easeOutCubic(Math.min(1, p * 2.2));
  const tx = x + 60;
  const ty = y + 26 + (1 - slide) * 28;
  const tw = 248;
  const th = h - 52;

  ctx.save();
  ctx.globalAlpha = slide;
  roundRectPath(ctx, tx, ty, tw, th, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.font = '700 15px "IBM Plex Mono", monospace';
  ctx.fillText('TIENDA NORTE EXPRESS', tx + tw / 2, ty + 34);
  ctx.fillStyle = '#64748B';
  ctx.font = '400 10px "IBM Plex Mono", monospace';
  ctx.fillText('Av. Juárez #240 · Tel 55 1234 5678', tx + tw / 2, ty + 52);
  ctx.fillText('------------------------------', tx + tw / 2, ty + 70);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1E293B';
  ctx.font = '500 11px "IBM Plex Mono", monospace';
  ctx.fillText('Folio: VTA-00142', tx + 22, ty + 90);
  ctx.fillText('Cajero: @lucia', tx + 22, ty + 108);
  ctx.fillText('1× Café grano      $285.00', tx + 22, ty + 138);
  ctx.fillText('2× Azúcar 2kg      $136.00', tx + 22, ty + 158);
  ctx.fillText('1× Aceite 900ml     $54.00', tx + 22, ty + 178);
  ctx.fillStyle = '#64748B';
  ctx.fillText('------------------------------', tx + 22, ty + 200);
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 15px "IBM Plex Mono", monospace';
  ctx.fillText('TOTAL: $551.00', tx + 22, ty + 228);
  ctx.font = '400 10px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#475569';
  ctx.textAlign = 'center';
  ctx.fillText('¡Gracias por su compra!', tx + tw / 2, ty + th - 36);
  ctx.fillText('Formato térmico 58mm / 80mm', tx + tw / 2, ty + th - 18);
  ctx.textAlign = 'left';
  ctx.restore();

  const waEnter = easeOutBack(Math.max(0, Math.min(1, (p - 0.25) * 2.5)));
  const wx = tx + tw + 34;
  const wy = y + 66;
  const ww = w - (wx - x) - 34;
  const wh = 192;

  ctx.save();
  ctx.globalAlpha = easeOutCubic(Math.max(0, Math.min(1, (p - 0.22) * 3)));
  ctx.translate(wx + ww / 2, wy + wh / 2);
  ctx.scale(0.88 + 0.12 * waEnter, 0.88 + 0.12 * waEnter);
  roundRectPath(ctx, -ww / 2, -wh / 2, ww, wh, 16);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#065F46';
  ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Enviado por WhatsApp', -ww / 2 + 18, -wh / 2 + 34);
  ctx.fillStyle = '#064E3B';
  ctx.font = '400 12px "Plus Jakarta Sans", sans-serif';
  wrapText(
    ctx,
    'Hola, te compartimos tu comprobante VTA-00142 por $551.00. Gracias por preferirnos.',
    -ww / 2 + 18,
    -wh / 2 + 64,
    ww - 36,
    20,
    4
  );
  roundRectPath(ctx, -ww / 2 + 18, wh / 2 - 44, ww - 36, 28, 8);
  ctx.fillStyle = '#15803D';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Listo con un toque', 0, wh / 2 - 26);
  ctx.restore();

  // Final CTA strip underneath WhatsApp card
  const ctaShow = easeOutCubic(Math.max(0, Math.min(1, (p - 0.48) * 2.6)));
  ctx.save();
  ctx.globalAlpha = ctaShow;
  roundRectPath(ctx, wx, wy + wh + 22, ww, 52, 12);
  ctx.fillStyle = '#0F766E';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Pide tu usuario y empieza hoy', wx + ww / 2, wy + wh + 52);
  ctx.textAlign = 'left';
  ctx.restore();
}

export function renderPromoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsedSec: number
) {
  const clamped = Math.max(0, Math.min(TOTAL_PROMO_DURATION - 0.001, elapsedSec));
  let acc = 0;
  let sceneIdx = 0;
  for (let i = 0; i < PROMO_SCENES.length; i++) {
    if (clamped < acc + PROMO_SCENES[i].durationSec) {
      sceneIdx = i;
      break;
    }
    acc += PROMO_SCENES[i].durationSec;
  }

  const scene = PROMO_SCENES[sceneIdx];
  const localSec = clamped - acc;
  const p = Math.max(0, Math.min(1, localSec / scene.durationSec));
  const enter = easeOutCubic(Math.min(1, localSec / 0.55));
  const exitFade = localSec > scene.durationSec - 0.45 ? (scene.durationSec - localSec) / 0.45 : 1;
  const alpha = Math.max(0, Math.min(1, enter * exitFade));

  drawBackground(ctx, width, height, sceneIdx, localSec);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px "Bricolage Grotesque", sans-serif';
  ctx.fillText('KajaPOS', 56, 54);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${String(sceneIdx + 1).padStart(2, '0')} / ${String(PROMO_SCENES.length).padStart(2, '0')}  ·  ${scene.shortLabel}`,
    width - 56,
    52
  );
  ctx.textAlign = 'left';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(0, (1 - enter) * 18);

  ctx.fillStyle = '#5EEAD4';
  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    scene.indexLabel === 'Inicio' ? 'Presentación del sistema' : `Paso ${scene.indexLabel} · ${scene.shortLabel}`,
    56,
    180
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 46px "Bricolage Grotesque", sans-serif';
  wrapText(ctx, scene.title, 56, 238, 520, 54, 3);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 21px "Plus Jakarta Sans", sans-serif';
  wrapText(ctx, scene.subtitle, 56, 404, 490, 32, 3);

  ctx.fillStyle = '#99F6E4';
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(scene.highlights.join('   ·   '), 56, 534);

  ctx.restore();

  ctx.save();
  ctx.globalAlpha = alpha;
  const vx = 602;
  const vy = 112;
  const vw = width - vx - 48;
  const vh = height - vy - 118;

  if (scene.id === 'intro') drawSceneVisualIntro(ctx, vx, vy, vw, vh, p);
  else if (scene.id === 'access') drawSceneVisualAccess(ctx, vx, vy, vw, vh, p);
  else if (scene.id === 'pos') drawSceneVisualPOS(ctx, vx, vy, vw, vh, p);
  else if (scene.id === 'inventory') drawSceneVisualInventory(ctx, vx, vy, vw, vh, p);
  else if (scene.id === 'credits') drawSceneVisualCredits(ctx, vx, vy, vw, vh, p);
  else if (scene.id === 'closures') drawSceneVisualClosures(ctx, vx, vy, vw, vh, p);
  else drawSceneVisualTickets(ctx, vx, vy, vw, vh, p);

  ctx.restore();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(0, height - 88, width, 88);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.fillRect(0, height - 88, width, 1);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  wrapText(ctx, scene.narration, width / 2, height - 54, width - 160, 24, 2);
  ctx.textAlign = 'left';

  ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.fillRect(0, height - 5, width, 5);
  ctx.fillStyle = '#14B8A6';
  ctx.fillRect(0, height - 5, width * (clamped / TOTAL_PROMO_DURATION), 5);
}

export function getSceneStartTime(index: number): number {
  let sum = 0;
  for (let i = 0; i < index; i++) {
    sum += PROMO_SCENES[i].durationSec;
  }
  return sum;
}

export function getSceneIndexAtTime(elapsedSec: number): number {
  let acc = 0;
  for (let i = 0; i < PROMO_SCENES.length; i++) {
    acc += PROMO_SCENES[i].durationSec;
    if (elapsedSec < acc) return i;
  }
  return PROMO_SCENES.length - 1;
}
