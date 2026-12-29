import { useEffect, useRef } from 'react';

interface SushiLoaderProps {
  mode?: 'splash' | 'overlay';
  label?: string;
}

interface SauceDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  maxLife: number;
  life: number;
  stretch: number;
}

interface SauceRing {
  radius: number;
  alpha: number;
}

/**
 * Full-screen or overlay loading animation featuring:
 * - Two chopsticks tossing 1 salmon nigiri sushi upward and catching it on landing
 * - Outward soy sauce splashes on every single catch
 * - Bold red-and-white "Sushizza" script wordmark styled after the restaurant logo
 */
export function SushiLoader({ mode = 'splash', label }: SushiLoaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 340;
    const height = 240;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let prevCycleIndex = -1;

    const cycleDuration = 1.05; // seconds per toss-and-catch
    const baseSushiY = 166;
    const centerX = width / 2;

    const drops: SauceDrop[] = [];
    const rings: SauceRing[] = [];

    const spawnSauceSplash = () => {
      rings.push({ radius: 14, alpha: 0.5 });
      const count = 20;
      for (let i = 0; i < count; i++) {
        // Fan splashes widely left, right, upward, and slightly down
        const side = i % 2 === 0 ? -1 : 1;
        const spreadAngle =
          side === -1
            ? Math.PI + (Math.random() * 1.15 - 0.15) // left/up
            : -Math.random() * 1.15 + 0.15; // right/up
        const speed = 95 + Math.random() * 195;
        drops.push({
          x: centerX + (Math.random() - 0.5) * 32,
          y: baseSushiY + 10 + (Math.random() - 0.5) * 6,
          vx: Math.cos(spreadAngle) * speed,
          vy: Math.sin(spreadAngle) * speed - 65 - Math.random() * 55,
          radius: 2.8 + Math.random() * 4.8,
          alpha: 0.95,
          maxLife: 0.45 + Math.random() * 0.45,
          life: 0,
          stretch: 1 + Math.random() * 0.8,
        });
      }
      // Small crown droplets going straight up/side
      for (let i = 0; i < 6; i++) {
        drops.push({
          x: centerX + (Math.random() - 0.5) * 20,
          y: baseSushiY + 6,
          vx: (Math.random() - 0.5) * 260,
          vy: -130 - Math.random() * 120,
          radius: 2 + Math.random() * 2.5,
          alpha: 0.85,
          maxLife: 0.38 + Math.random() * 0.25,
          life: 0,
          stretch: 1.5,
        });
      }
    };

    const drawSushiNigiri = (x: number, y: number, angle: number, scaleX: number, scaleY: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(scaleX, scaleY);

      // Rice bed
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#E5DFD6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-27, -2, 54, 24, 11);
      ctx.fill();
      ctx.stroke();

      // Subtle rice grain texture
      ctx.fillStyle = '#ECE6DD';
      ctx.beginPath();
      ctx.ellipse(-11, 10, 4.2, 2.2, 0.2, 0, Math.PI * 2);
      ctx.ellipse(2, 13, 4.2, 2.2, -0.15, 0, Math.PI * 2);
      ctx.ellipse(15, 9, 3.8, 2.0, 0.3, 0, Math.PI * 2);
      ctx.fill();

      // Nori band (matches logo dark seaweed wrap)
      ctx.fillStyle = '#1E1B18';
      ctx.beginPath();
      ctx.roundRect(-12, -11, 24, 34, 4);
      ctx.fill();

      // Salmon topping
      const salmonGrad = ctx.createLinearGradient(-32, -16, 32, 6);
      salmonGrad.addColorStop(0, '#FF7D45');
      salmonGrad.addColorStop(0.55, '#FF5C28');
      salmonGrad.addColorStop(1, '#E84419');
      ctx.fillStyle = salmonGrad;
      ctx.beginPath();
      ctx.moveTo(-34, 4);
      ctx.quadraticCurveTo(-24, -18, 0, -19);
      ctx.quadraticCurveTo(24, -18, 34, 4);
      ctx.quadraticCurveTo(20, 8, 0, 5);
      ctx.quadraticCurveTo(-20, 8, -34, 4);
      ctx.closePath();
      ctx.fill();

      // White outline to match logo aesthetic
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Glossy salmon fat stripes
      ctx.strokeStyle = 'rgba(255, 240, 224, 0.72)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (const ox of [-18, -5, 8, 20]) {
        ctx.beginPath();
        ctx.moveTo(ox - 5, -13);
        ctx.quadraticCurveTo(ox + 2, -6, ox + 5, 1);
        ctx.stroke();
      }

      // Fresh soy gleam on top
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-16, -11);
      ctx.quadraticCurveTo(0, -15, 14, -11);
      ctx.stroke();

      ctx.restore();
    };

    const drawChopstick = (isBottom: boolean, yOffset: number, openAngle: number) => {
      ctx.save();
      // Right-anchored pair of crisp red-and-white Japanese chopsticks
      const pivotX = width - 16;
      const pivotY = baseSushiY + (isBottom ? 24 : 8) + yOffset;
      ctx.translate(pivotX, pivotY);
      ctx.rotate(openAngle);

      // Shadow
      ctx.save();
      ctx.translate(0, 6);
      ctx.fillStyle = 'rgba(120, 0, 0, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(-210, -2.5);
      ctx.lineTo(-210, 2.5);
      ctx.lineTo(0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // White border around chopstick (echoes logo style)
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(2, -7.5);
      ctx.lineTo(-214, -4.5);
      ctx.lineTo(-214, 4.5);
      ctx.lineTo(2, 8.5);
      ctx.closePath();
      ctx.fill();

      // Wood/Red body
      const bodyGrad = ctx.createLinearGradient(0, -5, -210, 5);
      bodyGrad.addColorStop(0, '#DC1414');
      bodyGrad.addColorStop(0.32, '#DC1414');
      bodyGrad.addColorStop(0.35, '#F5EFE6');
      bodyGrad.addColorStop(0.39, '#E4C399');
      bodyGrad.addColorStop(1, '#C6955B');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(-210, -2.4);
      ctx.lineTo(-210, 2.4);
      ctx.lineTo(0, 6);
      ctx.closePath();
      ctx.fill();

      // Decorative white grip bands on chopstick handle
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-38, -4.8, 4.5, 10.2);
      ctx.fillRect(-52, -4.5, 3, 9.6);

      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const cycleIndex = Math.floor(elapsed / cycleDuration);
      const t = (elapsed % cycleDuration) / cycleDuration; // 0..1

      // Catch moment happens right at the start of each cycle after the first toss
      const airborneStart = 0.14;
      const airborneEnd = 0.84;

      // Trigger soy sauce splash when sushi lands back on chopsticks!
      if (cycleIndex !== prevCycleIndex) {
        prevCycleIndex = cycleIndex;
        if (cycleIndex > 0) {
          spawnSauceSplash();
        }
      }

      // Compute sushi position, rotation & squash/stretch
      let sushiY = baseSushiY;
      let sushiAngle = 0;
      let scaleX = 1;
      let scaleY = 1;
      let chopstickDip = 0;
      let topOpen = -0.09;
      let bottomOpen = 0.04;

      if (t >= airborneStart && t <= airborneEnd) {
        // Flying through the sky in a crisp parabolic arc
        const u = (t - airborneStart) / (airborneEnd - airborneStart); // 0..1
        const arc = 4 * u * (1 - u); // peak 1 at u=0.5
        sushiY = baseSushiY - arc * 108;
        sushiAngle = u * Math.PI * 2; // playful full flip
        // Subtle vertical stretch during launch & fall
        const speedAbs = Math.abs(1 - 2 * u);
        scaleY = 1 + speedAbs * 0.08;
        scaleX = 1 - speedAbs * 0.06;

        // Chopsticks flick upward on toss, then open slightly waiting to catch
        if (u < 0.2) {
          chopstickDip = -Math.sin((u / 0.2) * Math.PI) * 14;
          topOpen = -0.19;
          bottomOpen = 0.08;
        } else {
          chopstickDip = 3;
          topOpen = -0.15;
          bottomOpen = 0.06;
        }
      } else if (t < airborneStart) {
        // Impact squash & recoil right after catch!
        const c = t / airborneStart; // 0..1
        const bounce = Math.sin(c * Math.PI);
        chopstickDip = bounce * 16;
        sushiY = baseSushiY + bounce * 16;
        scaleX = 1 + bounce * 0.17;
        scaleY = 1 - bounce * 0.15;
        topOpen = -0.07;
        bottomOpen = 0.03;
      } else {
        // Anticipation crouch right before launching up again
        const p = (t - airborneEnd) / (1 - airborneEnd); // 0..1
        const dip = Math.sin(p * Math.PI);
        chopstickDip = dip * 11;
        sushiY = baseSushiY + dip * 11;
        scaleX = 1 + dip * 0.08;
        scaleY = 1 - dip * 0.07;
      }

      // Clear canvas
      ctx.clearRect(0, 0, width, height);

      // Update & draw expanding soy sauce impact rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.radius += dt * 165;
        ring.alpha -= dt * 1.45;
        if (ring.alpha <= 0) {
          rings.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${ring.alpha * 0.7})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(centerX, baseSushiY + 14, ring.radius, ring.radius * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Update & draw soy sauce splash droplets
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          drops.splice(i, 1);
          continue;
        }
        d.vy += 520 * dt; // gravity
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        const progress = d.life / d.maxLife;
        const alpha = (1 - progress) * d.alpha;
        const angle = Math.atan2(d.vy, d.vx);

        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(angle);
        // Glossy deep dark soy sauce droplet
        ctx.fillStyle = `rgba(42, 17, 10, ${alpha})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, d.radius * d.stretch, d.radius * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        // Tiny warm amber edge highlight
        ctx.fillStyle = `rgba(180, 90, 30, ${alpha * 0.45})`;
        ctx.beginPath();
        ctx.ellipse(-d.radius * 0.25, -d.radius * 0.2, d.radius * 0.35, d.radius * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Dynamic shadow on imaginary table under chopsticks
      const heightFactor = Math.max(0.25, 1 - (baseSushiY - sushiY) / 145);
      ctx.fillStyle = `rgba(110, 0, 0, ${0.14 * heightFactor})`;
      ctx.beginPath();
      ctx.ellipse(centerX, 204, 34 * heightFactor, 7 * heightFactor, 0, 0, Math.PI * 2);
      ctx.fill();

      // Back chopstick
      drawChopstick(false, chopstickDip - 4, topOpen);
      // Flying / caught sushi piece
      drawSushiNigiri(centerX - 18, sushiY, sushiAngle, scaleX, scaleY);
      // Front chopstick
      drawChopstick(true, chopstickDip, bottomOpen);

      rafId = requestAnimationFrame(frame);
    };

    // Initial gentle splash on mount so user immediately sees sauce action
    spawnSauceSplash();
    rafId = requestAnimationFrame(frame);

    return () => cancelAnimationFrame(rafId);
  }, []);

  const isSplash = mode === 'splash';

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center select-none ${
        isSplash
          ? 'bg-[#DC1414]'
          : 'bg-[#DC1414]/92 backdrop-blur-sm animate-fade-in'
      }`}
      role="status"
      aria-live="polite"
      aria-label="Sushizza yüklənir"
    >
      {/* Subtle radial glow matching the circular red logo */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(255,95,70,0.45) 0%, rgba(220,20,20,0) 58%)',
        }}
      />

      <div className="relative flex flex-col items-center px-6">
        {/* 2 Chopsticks tossing sushi + soy sauce splash canvas */}
        <canvas
          ref={canvasRef}
          className="h-[220px] w-[310px] sm:h-[240px] sm:w-[340px]"
          aria-hidden="true"
        />

        {/* Exact logo-inspired Sushizza script wordmark */}
        <div className="-mt-6 flex flex-col items-center">
          <svg
            viewBox="0 0 380 120"
            className="h-auto w-[260px] sm:w-[320px] drop-shadow-[0_10px_22px_rgba(90,0,0,0.28)]"
            aria-label="Sushizza"
          >
            <g transform="rotate(-6 190 58)">
              <text
                x="190"
                y="74"
                textAnchor="middle"
                fontFamily="'Lobster Two', cursive"
                fontWeight="700"
                fontStyle="italic"
                fontSize="86"
                fill="#DC1414"
                stroke="#FFFFFF"
                strokeWidth="15"
                strokeLinejoin="round"
                paintOrder="stroke fill"
              >
                Sushizza
              </text>
              {/* Signature brush underline swoosh matching the logo */}
              <path
                d="M 62 96 Q 190 80 318 89"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="14"
                strokeLinecap="round"
              />
              <path
                d="M 62 96 Q 190 80 318 89"
                fill="none"
                stroke="#DC1414"
                strokeWidth="6.5"
                strokeLinecap="round"
              />
            </g>
          </svg>
          {label ? (
            <p className="mt-2 text-sm font-medium tracking-wide text-white/95">{label}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
