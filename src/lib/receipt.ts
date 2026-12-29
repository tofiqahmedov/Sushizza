import {
  formatAZN,
  type AppliedPromoResult,
  type CartItem,
  type CustomerOrderInfo,
} from '../../shared/types.ts';

export interface ReceiptInput {
  orderNumber: string;
  createdAt: Date;
  items: CartItem[];
  productSavings: number;
  subtotal: number;
  appliedPromo: AppliedPromoResult | null;
  finalTotal: number;
  customer: CustomerOrderInfo;
  logoUrl: string;
  whatsappNumber: string;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function formatDateAz(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export async function generateReceiptPng(input: ReceiptInput): Promise<string> {
  // Ensure webfonts are loaded before drawing receipt text
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed with fallbacks
    }
  }

  const width = 900;
  const padX = 56;
  const contentW = width - padX * 2;

  // Measure dynamic height with a temporary canvas context
  const probeCanvas = document.createElement('canvas');
  const pCtx = probeCanvas.getContext('2d')!;

  const hasCustomer = Boolean(
    input.customer.name.trim() ||
      input.customer.phone.trim() ||
      input.customer.address.trim() ||
      input.customer.note.trim()
  );

  let estimatedCustomerH = 0;
  const customerRows: Array<{ label: string; value: string; lines: string[] }> = [];
  if (hasCustomer) {
    pCtx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    const fields = [
      { label: 'Müştəri', value: input.customer.name.trim() },
      { label: 'Telefon', value: input.customer.phone.trim() },
      { label: 'Ünvan', value: input.customer.address.trim() },
      { label: 'Qeyd', value: input.customer.note.trim() },
    ].filter((f) => Boolean(f.value));

    estimatedCustomerH = 44;
    for (const f of fields) {
      const lines = wrapText(pCtx, f.value, contentW - 140);
      customerRows.push({ label: f.label, value: f.value, lines });
      estimatedCustomerH += Math.max(1, lines.length) * 30 + 10;
    }
    estimatedCustomerH += 24;
  }

  let itemsHeight = 0;
  const measuredItems = input.items.map((item) => {
    pCtx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    const addonSuffix =
      item.selectedAddons.length > 0
        ? ` (${item.selectedAddons.map((a) => a.name).join(', ')})`
        : '';
    const titleLines = wrapText(pCtx, `${item.product.name}${addonSuffix}`, contentW - 210);
    const addonLines = item.selectedAddons.length;
    const h = titleLines.length * 32 + (addonLines > 0 ? addonLines * 26 + 8 : 0) + 34;
    itemsHeight += h;
    return { item, titleLines, h };
  });

  const headerH = 260;
  const metaH = 92;
  const tableHeaderH = 46;
  const totalsH =
    110 +
    (input.productSavings > 0 ? 42 : 0) +
    (input.appliedPromo ? 44 : 0) +
    96;
  const footerH = 148;
  const totalHeight = headerH + metaH + estimatedCustomerH + tableHeaderH + itemsHeight + totalsH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d')!;

  // White crisp receipt background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, totalHeight);

  // Subtle top red border frame accent
  ctx.fillStyle = '#DC1414';
  ctx.fillRect(0, 0, width, headerH);

  // Soft radial highlight on header
  const grad = ctx.createRadialGradient(width / 2, 100, 10, width / 2, 110, 420);
  grad.addColorStop(0, 'rgba(255, 110, 90, 0.35)');
  grad.addColorStop(1, 'rgba(220, 20, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, headerH);

  // Draw circular Sushizza logo
  const logoImg = await loadImage(input.logoUrl);
  const logoCenterX = width / 2;
  const logoCenterY = 98;
  const logoRadius = 62;

  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCenterX, logoCenterY, logoRadius + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, logoRadius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      logoImg,
      logoCenterX - logoRadius,
      logoCenterY - logoRadius,
      logoRadius * 2,
      logoRadius * 2
    );
    ctx.restore();
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCenterX, logoCenterY, logoRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#DC1414';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'italic 700 30px "Lobster Two", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Sushizza', logoCenterX, logoCenterY);
    ctx.restore();
  }

  // Script brand title inside red header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 700 52px "Lobster Two", cursive';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineJoin = 'round';
  ctx.strokeText('Sushizza', width / 2, 202);
  ctx.fillStyle = '#DC1414';
  ctx.fillText('Sushizza', width / 2, 202);

  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('RƏSMİ SİFARİŞ ÇEKİ', width / 2, 240);

  // Serrated edge under red header
  ctx.fillStyle = '#FFFFFF';
  const toothW = 24;
  ctx.beginPath();
  ctx.moveTo(0, headerH);
  for (let x = 0; x <= width; x += toothW) {
    ctx.lineTo(x + toothW / 2, headerH - 12);
    ctx.lineTo(x + toothW, headerH);
  }
  ctx.lineTo(width, headerH + 6);
  ctx.lineTo(0, headerH + 6);
  ctx.closePath();
  ctx.fill();

  let y = headerH + 34;

  // Order metadata row
  ctx.textAlign = 'left';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#73737D';
  ctx.fillText('Sifariş №', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText('Tarix və saat', width - padX, y);

  y += 30;
  ctx.textAlign = 'left';
  ctx.font = '800 28px "Outfit", sans-serif';
  ctx.fillStyle = '#DC1414';
  ctx.fillText(input.orderNumber, padX, y);
  ctx.textAlign = 'right';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#18181B';
  ctx.fillText(formatDateAz(input.createdAt), width - padX, y);

  y += 28;
  // Red hairline divider
  ctx.strokeStyle = '#F2D0D0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  // Optional customer info box
  if (hasCustomer) {
    y += 22;
    const boxY = y;
    const boxH = estimatedCustomerH - 22;
    ctx.fillStyle = '#FFF5F5';
    ctx.strokeStyle = '#F5C6C6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(padX, boxY, contentW, boxH, 16);
    ctx.fill();
    ctx.stroke();

    let cy = boxY + 30;
    for (const row of customerRows) {
      ctx.textAlign = 'left';
      ctx.font = '700 19px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#B31212';
      ctx.fillText(`${row.label}:`, padX + 22, cy);
      ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#18181B';
      for (let i = 0; i < row.lines.length; i++) {
        ctx.fillText(row.lines[i], padX + 128, cy + i * 30);
      }
      cy += Math.max(1, row.lines.length) * 30 + 10;
    }
    y = boxY + boxH + 22;
  } else {
    y += 18;
  }

  // Table header
  ctx.textAlign = 'left';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#DC1414';
  ctx.fillText('MƏHSUL', padX, y + 18);
  ctx.textAlign = 'center';
  ctx.fillText('SAY', width - padX - 165, y + 18);
  ctx.textAlign = 'right';
  ctx.fillText('MƏBLƏĞ', width - padX, y + 18);
  y += 38;

  ctx.strokeStyle = '#DC1414';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  // Items list
  for (const entry of measuredItems) {
    const { item, titleLines } = entry;
    y += 26;

    ctx.textAlign = 'left';
    ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#18181B';
    titleLines.forEach((line, i) => {
      ctx.fillText(line, padX, y + i * 32);
    });

    const lineTotal = item.unitFinalPrice * item.quantity;
    ctx.textAlign = 'center';
    ctx.font = '700 24px "Outfit", sans-serif';
    ctx.fillStyle = '#3F3F46';
    ctx.fillText(`×${item.quantity}`, width - padX - 165, y);

    ctx.textAlign = 'right';
    ctx.font = '700 24px "Outfit", sans-serif';
    ctx.fillStyle = '#18181B';
    ctx.fillText(formatAZN(lineTotal), width - padX, y);

    y += titleLines.length * 32;

    if (item.selectedAddons.length > 0) {
      ctx.textAlign = 'left';
      ctx.font = '500 19px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#B31212';
      for (const addon of item.selectedAddons) {
        const addonLabel =
          addon.price > 0
            ? `+ ${addon.name} (+${formatAZN(addon.price)})`
            : `+ ${addon.name} (Pulsuz)`;
        ctx.fillText(addonLabel, padX + 12, y + 2);
        y += 26;
      }
      y += 4;
    }

    ctx.strokeStyle = '#EFEFF2';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(padX, y + 6);
    ctx.lineTo(width - padX, y + 6);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 12;
  }

  y += 24;

  // Subtotal row
  const drawSummaryRow = (label: string, value: string, color = '#18181B', bold = false) => {
    ctx.textAlign = 'left';
    ctx.font = `${bold ? '700' : '500'} 23px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#52525B';
    ctx.fillText(label, padX, y);
    ctx.textAlign = 'right';
    ctx.font = `${bold ? '700' : '600'} 24px "Outfit", sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(value, width - padX, y);
    y += 40;
  };

  drawSummaryRow('Ara cəm', formatAZN(input.subtotal));

  if (input.productSavings > 0) {
    drawSummaryRow('Məhsul endirimi', `-${formatAZN(input.productSavings)}`, '#DC1414');
  }

  if (input.appliedPromo) {
    drawSummaryRow(
      `Promo kod (${input.appliedPromo.code})`,
      `-${formatAZN(input.appliedPromo.discountAmount)}`,
      '#DC1414',
      true
    );
  }

  y += 10;

  // Bold red final total banner
  ctx.fillStyle = '#DC1414';
  ctx.beginPath();
  ctx.roundRect(padX, y, contentW, 82, 18);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('YEKUN MƏBLƏĞ', padX + 28, y + 41);

  ctx.textAlign = 'right';
  ctx.font = '800 38px "Outfit", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(formatAZN(input.finalTotal), width - padX - 28, y + 41);

  y += 116;

  // Footer note
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#18181B';
  ctx.fillText('Sifarişiniz üçün təşəkkür edirik!', width / 2, y + 20);

  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#DC1414';
  ctx.fillText(
    `WhatsApp: +${input.whatsappNumber.slice(0, 3)} ${input.whatsappNumber.slice(3, 5)} ${input.whatsappNumber.slice(5, 8)} ${input.whatsappNumber.slice(8, 10)} ${input.whatsappNumber.slice(10)}`,
    width / 2,
    y + 54
  );

  // Decorative bottom red band with serrated edge
  const bottomBarH = 32;
  ctx.fillStyle = '#DC1414';
  ctx.fillRect(0, totalHeight - bottomBarH, width, bottomBarH);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, totalHeight - bottomBarH);
  for (let x = 0; x <= width; x += toothW) {
    ctx.lineTo(x + toothW / 2, totalHeight - bottomBarH + 10);
    ctx.lineTo(x + toothW, totalHeight - bottomBarH);
  }
  ctx.lineTo(width, totalHeight - bottomBarH - 4);
  ctx.lineTo(0, totalHeight - bottomBarH - 4);
  ctx.closePath();
  ctx.fill();

  return canvas.toDataURL('image/png');
}

export function buildWhatsAppOrderMessage(
  input: ReceiptInput,
  receiptLink?: string
): string {
  const lines: string[] = [];
  lines.push('🍣 *SUSHIZZA — YENİ SİFARİŞ* 🍕');
  lines.push('━━━━━━━━━━━━━━━━━━');
  lines.push(`📋 *Sifariş №:* ${input.orderNumber}`);
  lines.push(`🕒 *Tarix:* ${formatDateAz(input.createdAt)}`);
  lines.push('');

  const hasCustomer =
    input.customer.name.trim() ||
    input.customer.phone.trim() ||
    input.customer.address.trim() ||
    input.customer.note.trim();

  if (hasCustomer) {
    lines.push('👤 *Müştəri məlumatları:*');
    if (input.customer.name.trim()) lines.push(`• Ad: ${input.customer.name.trim()}`);
    if (input.customer.phone.trim()) lines.push(`• Telefon: ${input.customer.phone.trim()}`);
    if (input.customer.address.trim()) lines.push(`• Ünvan: ${input.customer.address.trim()}`);
    if (input.customer.note.trim()) lines.push(`• Qeyd: ${input.customer.note.trim()}`);
    lines.push('');
  }

  lines.push('🛒 *Sifariş edilən məhsullar:*');
  input.items.forEach((item, index) => {
    const addonNames = item.selectedAddons.map((a) => a.name).join(', ');
    const displayName = addonNames
      ? `${item.product.name} (${addonNames})`
      : item.product.name;
    const lineTotal = item.unitFinalPrice * item.quantity;
    lines.push(
      `${index + 1}. *${displayName}* — ${item.quantity} ədəd × ${formatAZN(item.unitFinalPrice)} = *${formatAZN(lineTotal)}*`
    );
    if (item.selectedAddons.length > 0) {
      const addonDetails = item.selectedAddons
        .map((a) => (a.price > 0 ? `${a.name} (+${formatAZN(a.price)})` : `${a.name} (Pulsuz)`))
        .join(', ');
      lines.push(`   ↳ Əlavələr: ${addonDetails}`);
    }
  });

  lines.push('');
  lines.push('━━━━━━━━━━━━━━━━━━');
  lines.push(`💵 Ara cəm: ${formatAZN(input.subtotal)}`);
  if (input.productSavings > 0) {
    lines.push(`🏷️ Məhsul endirimi: -${formatAZN(input.productSavings)}`);
  }
  if (input.appliedPromo) {
    lines.push(
      `🎟️ Promo kod (*${input.appliedPromo.code}*): -${formatAZN(input.appliedPromo.discountAmount)}`
    );
  }
  lines.push(`✅ *YEKUN MƏBLƏĞ: ${formatAZN(input.finalTotal)}*`);
  lines.push('━━━━━━━━━━━━━━━━━━');

  if (receiptLink) {
    lines.push('');
    lines.push('🧾 *Sifariş çekinin şəkli:*');
    lines.push(receiptLink);
  }

  lines.push('');
  lines.push('Zəhmət olmasa sifarişin qəbul edildiyini və çatdırılma müddətini təsdiqləyin. Təşəkkürlər! 🙏');

  return lines.join('\n');
}

export function dataUrlToFile(dataUrl: string, filename: string): File | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length !== 2) return null;
    const mimeMatch = /data:(.*?);base64/.exec(parts[0]);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const binary = atob(parts[1]);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], filename, { type: mime });
  } catch {
    return null;
  }
}
