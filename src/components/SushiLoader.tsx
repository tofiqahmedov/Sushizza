import { useEffect, useRef } from 'react';

interface SushiLoaderProps {
  mode?: 'splash' | 'overlay';
  label?: string;
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  grow: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface ImpactSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
}

/**
 * Full-screen or overlay loading animation for Kassap Döner:
 * - Features the signature black-and-yellow Kassap Döner butcher cleaver (balta)
 * - Cleaver raises up, chops swiftly down onto the block, emitting billowing white smoke (duman)
 *   and crisp yellow sparks on every impact, repeating seamlessly.
 */
export function SushiLoader({ mode = 'splash', label }: SushiLoaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 360;
    const height = 260;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let prevCycle = -1;
    let impactedThisCycle = false;

    const cycleDuration = 0.92; // seconds per raise -> chop -> smoke
    const blockY = 192;
    const pivotX = 278;
    const pivotY = blockY - 12;

    const smokes: SmokePuff[] = [];
    const sparks: ImpactSpark[] = [];

    const spawnSmokeBurst = () => {
      // Billowing puffs bursting left, right, and upward from the blade impact
      for (let i = 0; i < 16; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const spreadX = (Math.random() - 0.5) * 95 + side * (20 + Math.random() * 48);
        smokes.push({
          x: 158 + (Math.random() - 0.5) * 86,
          y: blockY - 4 - Math.random() * 10,
          vx: spreadX * 0.95,
          vy: -(48 + Math.random() * 78),
          radius: 10 + Math.random() * 14,
          grow: 22 + Math.random() * 24,
          alpha: 0.78 + Math.random() * 0.2,
          life: 0,
          maxLife: 0.78 + Math.random() * 0.48,
        });
      }
      // Crisp bright yellow/white sparks at impact line
      for (let i = 0; i < 10; i++) {
        const angle = i % 2 === 0 ? Math.PI + Math.random() * 0.9 : -Math.random() * 0.9;
        const speed = 115 + Math.random() * 145;
        sparks.push({
          x: 150 + (Math.random() - 0.5) * 70,
          y: blockY - 2,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 30,
          len: 9 + Math.random() * 10,
          life: 0,
          maxLife: 0.24 + Math.random() * 0.14,
        });
      }
    };

    const drawChoppingBlock = (recoilY: number, shakeX: number) => {
      ctx.save();
      ctx.translate(shakeX, recoilY);

      // Soft ground shadow
      ctx.fillStyle = 'rgba(22, 22, 24, 0.22)';
      ctx.beginPath();
      ctx.ellipse(174, blockY + 34, 118, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Thick dark butcher block matching Kassap Döner sign
      ctx.fillStyle = '#1C1C20';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(62, blockY, 224, 30, 10);
      ctx.fill();
      ctx.stroke();

      // Crisp yellow stripe accent on block front
      ctx.fillStyle = '#F5B800';
      ctx.beginPath();
      ctx.roundRect(68, blockY + 20, 212, 6, 3);
      ctx.fill();

      // Subtle glossy top cut surface
      ctx.fillStyle = '#2F2F36';
      ctx.beginPath();
      ctx.roundRect(68, blockY + 3, 212, 7, 3);
      ctx.fill();

      ctx.restore();
    };

    const drawCleaver = (angleRad: number, liftY: number) => {
      ctx.save();
      ctx.translate(pivotX, pivotY + liftY);
      ctx.rotate(angleRad);

      // White sticker-style outer glow so cleaver pops boldly on yellow & white
      ctx.save();
      ctx.shadowColor = 'rgba(22, 22, 24, 0.24)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 8;

      // Yellow cleaver blade (slanted rectangle like Kassap Döner logo)
      ctx.fillStyle = '#FFC400';
      ctx.strokeStyle = '#161618';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-206, -54);
      ctx.lineTo(-92, -62);
      ctx.lineTo(-82, 8);
      ctx.lineTo(-194, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Inner dark metallic cutting edge bevel along bottom of blade
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(-191, 1);
      ctx.lineTo(-85, -2);
      ctx.lineTo(-84, 5);
      ctx.lineTo(-192, 9);
      ctx.closePath();
      ctx.fill();

      // Subtle hanging hole at blade front corner
      ctx.fillStyle = '#161618';
      ctx.beginPath();
      ctx.arc(-188, -38, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Diagonal white gloss reflection on blade
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.beginPath();
      ctx.moveTo(-152, -52);
      ctx.lineTo(-128, -54);
      ctx.lineTo(-144, 0);
      ctx.lineTo(-168, 0);
      ctx.closePath();
      ctx.fill();

      // Black riveted handle (matches the 3 yellow rivets in Kassap Döner sign!)
      ctx.fillStyle = '#161618';
      ctx.strokeStyle = '#FFC400';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-92, -58);
      ctx.lineTo(14, -52);
      ctx.quadraticCurveTo(32, -50, 32, -32);
      ctx.quadraticCurveTo(32, -16, 12, -16);
      ctx.lineTo(-86, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Three signature yellow rivets on handle
      ctx.fillStyle = '#FFC400';
      for (const rx of [-58, -28, 2]) {
        ctx.beginPath();
        ctx.arc(rx, -37, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bold slanted "KASSAP" mark on blade
      ctx.fillStyle = '#161618';
      ctx.font = '800 18px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.save();
      ctx.translate(-138, -24);
      ctx.rotate(-0.04);
      ctx.fillText('DÖNER', 0, 0);
      ctx.restore();

      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const cycleIndex = Math.floor(elapsed / cycleDuration);
      const t = (elapsed % cycleDuration) / cycleDuration; // 0..1

      if (cycleIndex !== prevCycle) {
        prevCycle = cycleIndex;
        impactedThisCycle = false;
      }

      // Smooth chop curve: raise (0..0.46) -> fast strike down (0.46..0.60) -> hold/rebound + smoke (0.60..1.0)
      let angleRad = 0;
      let liftY = 0;
      let recoilY = 0;
      let shakeX = 0;

      if (t < 0.44) {
        // Raising cleaver upward
        const u = t / 0.44;
        const ease = 1 - Math.pow(1 - u, 3);
        angleRad = ease * 0.88; // pivots blade tip high up (clockwise around right handle!)
        liftY = -ease * 22;
      } else if (t < 0.56) {
        // Rapid powerful chop straight down!
        const u = (t - 0.44) / 0.12;
        const easeIn = u * u * u;
        angleRad = (1 - easeIn) * 0.88;
        liftY = -(1 - easeIn) * 22;
      } else {
        // Impact! Spawn smoke burst right once on contact
        if (!impactedThisCycle) {
          impactedThisCycle = true;
          spawnSmokeBurst();
        }
        const u = (t - 0.56) / 0.44;
        const decay = Math.exp(-u * 6.5);
        angleRad = -Math.sin(u * 26) * 0.03 * decay;
        recoilY = Math.sin(u * Math.PI) * 5 * decay;
        shakeX = Math.sin(u * 40) * 3.5 * decay;
      }

      ctx.clearRect(0, 0, width, height);

      // Update & draw billowing white smoke puffs BEHIND & rising around the blade
      for (let i = smokes.length - 1; i >= 0; i--) {
        const s = smokes[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          smokes.splice(i, 1);
          continue;
        }
        const p = s.life / s.maxLife;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.94;
        s.vy *= 0.97;
        s.radius += s.grow * dt;
        const fade = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
        const a = Math.max(0, fade * s.alpha);

        ctx.save();
        const sg = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.radius);
        sg.addColorStop(0, `rgba(255, 255, 255, ${a})`);
        sg.addColorStop(0.65, `rgba(248, 245, 232, ${a * 0.72})`);
        sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw chopping block
      drawChoppingBlock(recoilY, shakeX);

      // Draw cleaver blade motion streak on strike
      if (t >= 0.46 && t <= 0.58) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(pivotX, pivotY, 155, Math.PI + 0.08, Math.PI + 0.65);
        ctx.stroke();
        ctx.restore();
      }

      // Draw cleaver
      drawCleaver(angleRad, liftY);

      // Update & draw crisp impact sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 320 * dt;
        const a = 1 - sp.life / sp.maxLife;
        const ang = Math.atan2(sp.vy, sp.vx);

        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(ang);
        ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-sp.len, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    // Initial puff so frame 0 immediately has dynamic smoke energy
    spawnSmokeBurst();
    rafId = requestAnimationFrame(frame);

    return () => cancelAnimationFrame(rafId);
  }, []);

  const isSplash = mode === 'splash';

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center select-none ${
        isSplash
          ? 'bg-[#F5B800]'
          : 'bg-[#F5B800]/94 backdrop-blur-sm animate-fade-in'
      }`}
      role="status"
      aria-live="polite"
      aria-label="Kassap Döner yüklənir"
    >
      {/* Crisp white-gold radial spotlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(255,255,255,0.52) 0%, rgba(245,184,0,0) 62%)',
        }}
      />

      <div className="relative flex flex-col items-center px-6">
        {/* Animated Kassap Döner cleaver raising, chopping, and puffing smoke */}
        <canvas
          ref={canvasRef}
          className="h-[235px] w-[325px] sm:h-[260px] sm:w-[360px]"
          aria-hidden="true"
        />

        {/* Official Kassap Döner logo signboard */}
        <div className="-mt-2 flex flex-col items-center">
          <div className="aspect-[2.35/1] w-[220px] overflow-hidden rounded-2xl bg-white shadow-2xl shadow-black/25 ring-4 ring-white sm:w-[270px]">
            <img
              src="/assets/aistudio/image_5ca1ee8c_8aa4f19a.jpg"
              alt="Kassap Döner"
              referrerPolicy="no-referrer"
              className="h-full w-full scale-[1.06] object-cover object-center"
            />
          </div>
          {label ? (
            <p className="mt-3 text-sm font-bold tracking-wide text-[#161618]">{label}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
