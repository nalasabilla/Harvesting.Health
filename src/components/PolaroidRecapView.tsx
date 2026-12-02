import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  Grid,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AUTUMN_ASSETS, PILLAR_META } from '../lib/assets';
import { DailyReport, UserProfile } from '../types';

interface PolaroidRecapViewProps {
  user: UserProfile;
  reports: DailyReport[];
}

type LayoutMode = 'single' | 'grid2x2' | 'strip3';
type AspectMode = '9:16' | '1:1' | '4:5';
type ThemeId = 'olive' | 'maple' | 'oatmeal' | 'mulberry';

const PALETTES: Record<
  ThemeId,
  { name: string; bg: string; cardBg: string; ink: string; accent: string; sub: string }
> = {
  olive: {
    name: 'Olive Moss',
    bg: '#eef3df',
    cardBg: '#ffffff',
    ink: '#1b1c1a',
    accent: '#56642b',
    sub: '#46483c',
  },
  maple: {
    name: 'Autumn Maple',
    bg: '#fef3c7',
    cardBg: '#fffdf8',
    ink: '#1b1c1a',
    accent: '#b45309',
    sub: '#57534e',
  },
  oatmeal: {
    name: 'Oatmeal Cream',
    bg: '#f5f3ef',
    cardBg: '#ffffff',
    ink: '#1b1c1a',
    accent: '#56642b',
    sub: '#76786b',
  },
  mulberry: {
    name: 'Mulberry Dusk',
    bg: '#f6e6f1',
    cardBg: '#fffbfd',
    ink: '#1b1c1a',
    accent: '#8a4778',
    sub: '#5b4354',
  },
};

export const PolaroidRecapView: React.FC<PolaroidRecapViewProps> = ({
  user,
  reports,
}) => {
  const availablePhotos = useMemo(() => {
    const reportPhotos = reports
      .filter((r) => Boolean(r.photo_url))
      .map((r) => ({
        id: `rep-${r.id}`,
        src: r.photo_url as string,
        label: `${PILLAR_META[r.pillar].label}: ${r.title}`,
      }));

    const defaults = [
      { id: 'def-diet', src: AUTUMN_ASSETS.diet, label: 'Pola Makan Musim Gugur' },
      { id: 'def-ex', src: AUTUMN_ASSETS.exercise, label: 'Olahraga Pagi' },
      { id: 'def-sleep', src: AUTUMN_ASSETS.sleep, label: 'Tidur Berkualitas' },
      { id: 'def-water', src: AUTUMN_ASSETS.water, label: 'Hidrasi Murni' },
    ];

    return [...reportPhotos, ...defaults];
  }, [reports]);

  const [layout, setLayout] = useState<LayoutMode>('grid2x2');
  const [aspect, setAspect] = useState<AspectMode>('4:5');
  const [theme, setTheme] = useState<ThemeId>('oatmeal');
  const [showGridPattern, setShowGridPattern] = useState(true);
  const [showStreakStamp, setShowStreakStamp] = useState(true);
  const [showPenaltyFreeStamp, setShowPenaltyFreeStamp] = useState(
    user.penalty_balance === 0
  );
  const [showHealthStamp, setShowHealthStamp] = useState(true);
  const [caption, setCaption] = useState(
    'Konsistensi kecil setiap hari membentuk panen kesehatan di musim ini.'
  );
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([
    availablePhotos[0]?.src || AUTUMN_ASSETS.diet,
    availablePhotos[1]?.src || AUTUMN_ASSETS.exercise,
    availablePhotos[2]?.src || AUTUMN_ASSETS.sleep,
    availablePhotos[3]?.src || AUTUMN_ASSETS.water,
  ]);
  const [downloading, setDownloading] = useState(false);

  const palette = PALETTES[theme];
  const slotsNeeded = layout === 'single' ? 1 : layout === 'strip3' ? 3 : 4;

  const handleUploadCustomPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const uploadedUrl = reader.result;
        setSelectedPhotos((prev) => [uploadedUrl, ...prev.slice(0, 3)]);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleSelectPhoto = (src: string) => {
    setSelectedPhotos((prev) => {
      const next = [src, ...prev.filter((item) => item !== src)];
      return next.slice(0, 4);
    });
  };

  const loadHtmlImage = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const handleDownloadPNG = async () => {
    setDownloading(true);
    try {
      const width = 1080;
      const height = aspect === '9:16' ? 1920 : aspect === '1:1' ? 1080 : 1350;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, width, height);

      // Optional subtle autumn grid
      if (showGridPattern) {
        ctx.strokeStyle = 'rgba(27, 28, 26, 0.05)';
        ctx.lineWidth = 1;
        for (let x = 0; x < width; x += 36) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
        }
        for (let y = 0; y < height; y += 36) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
      }

      // Polaroid Outer Frame
      const pad = 72;
      const frameX = pad;
      const frameY = aspect === '9:16' ? 170 : 72;
      const frameW = width - pad * 2;
      const frameH = height - frameY - (aspect === '9:16' ? 170 : 72);

      ctx.shadowColor = 'rgba(27, 28, 26, 0.14)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 12;
      ctx.fillStyle = palette.cardBg;
      ctx.fillRect(frameX, frameY, frameW, frameH);
      ctx.shadowColor = 'transparent';

      // Inner Photo Area
      const innerPad = 42;
      const photoX = frameX + innerPad;
      const photoY = frameY + innerPad;
      const photoW = frameW - innerPad * 2;
      const photoH = frameH - 250;

      const drawCover = (
        img: HTMLImageElement,
        dx: number,
        dy: number,
        dw: number,
        dh: number
      ) => {
        const imgRatio = img.width / img.height;
        const boxRatio = dw / dh;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (imgRatio > boxRatio) {
          sw = img.height * boxRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / boxRatio;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      };

      const srcs = Array.from({ length: slotsNeeded }).map(
        (_, i) => selectedPhotos[i % selectedPhotos.length] || AUTUMN_ASSETS.diet
      );
      const imgs = await Promise.all(srcs.map((s) => loadHtmlImage(s)));

      if (layout === 'single') {
        drawCover(imgs[0], photoX, photoY, photoW, photoH);
      } else if (layout === 'grid2x2') {
        const gap = 16;
        const cellW = (photoW - gap) / 2;
        const cellH = (photoH - gap) / 2;
        imgs.slice(0, 4).forEach((img, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          drawCover(
            img,
            photoX + col * (cellW + gap),
            photoY + row * (cellH + gap),
            cellW,
            cellH
          );
        });
      } else {
        const gap = 16;
        const cellH = (photoH - gap * 2) / 3;
        imgs.slice(0, 3).forEach((img, idx) => {
          drawCover(img, photoX, photoY + idx * (cellH + gap), photoW, cellH);
        });
      }

      // Caption & Stamps Area
      const textStartY = photoY + photoH + 54;
      ctx.fillStyle = palette.accent;
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Harvesting.Health  ·  @${user.username}`, photoX, textStartY);

      ctx.fillStyle = palette.ink;
      ctx.font = 'italic 30px "Bodoni Moda", Georgia, serif';
      ctx.fillText(caption.slice(0, 56), photoX, textStartY + 46);

      // Achievement Stamps
      const stamps: string[] = [];
      if (showStreakStamp) stamps.push(`Streak ${user.streak_days} Hari`);
      if (showHealthStamp) stamps.push(`Health Bar ${user.health_bar}%`);
      if (showPenaltyFreeStamp) stamps.push('Bebas Denda');

      ctx.fillStyle = palette.sub;
      ctx.font = '500 20px "IBM Plex Mono", monospace';
      ctx.fillText(stamps.join('   •   '), photoX, textStartY + 94);

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `HarvestingHealth_Polaroid_${user.username}.png`;
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  const activeSlots = Array.from({ length: slotsNeeded }).map(
    (_, idx) => selectedPhotos[idx % selectedPhotos.length] || AUTUMN_ASSETS.diet
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4e2de] pb-5">
        <h1 className="font-display text-3xl font-semibold text-[#1b1c1a]">
          Polaroid Recap
        </h1>

        <button
          type="button"
          onClick={handleDownloadPNG}
          disabled={downloading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#56642b] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#3e4c16] disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>{downloading ? 'Merender PNG...' : 'Unduh PNG HD'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left Controls */}
        <section className="lg:col-span-5 rounded-2xl border border-[#e4e2de] bg-[#ffffff] p-6 space-y-6">
          {/* Layout & Aspect Ratio */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-[#46483c]">
              Tata Letak Kolase
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'single', label: '1 Utama' },
                  { id: 'grid2x2', label: 'Kolase 2x2' },
                  { id: 'strip3', label: 'Strip 3 Foto' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLayout(item.id)}
                  className={`rounded-xl py-2 text-xs font-semibold cursor-pointer ${
                    layout === item.id
                      ? 'bg-[#56642b] text-white'
                      : 'border border-[#e4e2de] bg-[#fbf9f5] text-[#46483c]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-[#46483c]">
              Rasio Kanvas Sosial Media
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: '9:16', label: '9:16 Story' },
                  { id: '4:5', label: '4:5 Feed' },
                  { id: '1:1', label: '1:1 Square' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAspect(item.id)}
                  className={`rounded-xl py-2 text-xs font-semibold cursor-pointer ${
                    aspect === item.id
                      ? 'bg-[#56642b] text-white'
                      : 'border border-[#e4e2de] bg-[#fbf9f5] text-[#46483c]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Autumn Palette */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-[#46483c]">
              Palet Warna Musim Gugur
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(PALETTES) as ThemeId[]).map((key) => {
                const p = PALETTES[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTheme(key)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      theme === key
                        ? 'border-[#56642b] bg-[#eef3df] text-[#1b1c1a]'
                        : 'border-[#e4e2de] bg-[#fbf9f5] text-[#46483c]'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-[#c6c8b8]"
                      style={{ backgroundColor: p.bg }}
                    />
                    <span>{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Caption & Stamps */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-[#46483c]">
              Catatan Kutipan Polaroid
            </label>
            <textarea
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full rounded-xl border border-[#e4e2de] bg-[#fbf9f5] px-3.5 py-2 text-xs focus:border-[#56642b] focus:outline-none"
            />
          </div>

          <div className="space-y-2 border-t border-[#efeeea] pt-4 text-xs text-[#46483c]">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <Grid className="h-3.5 w-3.5 text-[#56642b]" /> Tekstur Grid Kertas
              </span>
              <input
                type="checkbox"
                checked={showGridPattern}
                onChange={(e) => setShowGridPattern(e.target.checked)}
                className="accent-[#56642b]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-[#b45309]" /> Stempel Streak ({user.streak_days} Hari)
              </span>
              <input
                type="checkbox"
                checked={showStreakStamp}
                onChange={(e) => setShowStreakStamp(e.target.checked)}
                className="accent-[#56642b]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <Camera className="h-3.5 w-3.5 text-[#56642b]" /> Stempel Health Bar ({user.health_bar}%)
              </span>
              <input
                type="checkbox"
                checked={showHealthStamp}
                onChange={(e) => setShowHealthStamp(e.target.checked)}
                className="accent-[#56642b]"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Stempel Bebas Denda</span>
              <input
                type="checkbox"
                checked={showPenaltyFreeStamp}
                onChange={(e) => setShowPenaltyFreeStamp(e.target.checked)}
                className="accent-[#56642b]"
              />
            </label>
          </div>

          {/* Photo Picker */}
          <div className="space-y-3 border-t border-[#efeeea] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#46483c]">
                Pilih Foto Bukti ({slotsNeeded} slot)
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#56642b]">
                <Upload className="h-3.5 w-3.5" />
                <span>Unggah Foto</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadCustomPhoto}
                  className="hidden"
                />
              </label>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {availablePhotos.slice(0, 8).map((item) => {
                const isSelected = activeSlots.includes(item.src);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleSelectPhoto(item.src)}
                    title={item.label}
                    className={`relative aspect-square overflow-hidden rounded-lg border-2 cursor-pointer ${
                      isSelected ? 'border-[#56642b]' : 'border-transparent'
                    }`}
                  >
                    <img
                      src={item.src}
                      alt={item.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    {isSelected && (
                      <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#56642b] text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right Live Polaroid Canvas Preview */}
        <section className="lg:col-span-7 flex flex-col items-center justify-center rounded-2xl border border-[#e4e2de] bg-[#f5f3ef] p-6 sm:p-10">
          <div
            className="w-full max-w-md rounded-2xl p-6 sm:p-8 transition-colors shadow-sm"
            style={{
              backgroundColor: palette.bg,
              aspectRatio:
                aspect === '9:16' ? '9 / 16' : aspect === '1:1' ? '1 / 1' : '4 / 5',
              backgroundImage: showGridPattern
                ? 'linear-gradient(to right, rgba(27,28,26,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(27,28,26,0.05) 1px, transparent 1px)'
                : undefined,
              backgroundSize: showGridPattern ? '24px 24px' : undefined,
            }}
          >
            <div
              className="flex h-full flex-col justify-between rounded-sm p-4 shadow-lg"
              style={{ backgroundColor: palette.cardBg }}
            >
              {/* Photo Grid */}
              <div
                className={`flex-1 overflow-hidden ${
                  layout === 'single'
                    ? 'grid grid-cols-1'
                    : layout === 'grid2x2'
                      ? 'grid grid-cols-2 grid-rows-2 gap-2'
                      : 'grid grid-cols-1 grid-rows-3 gap-2'
                }`}
              >
                {activeSlots.map((src, i) => (
                  <div key={i} className="relative h-full w-full overflow-hidden bg-[#efeeea]">
                    <img
                      src={src}
                      alt={`Kolase ${i + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>

              {/* Polaroid Bottom Typography */}
              <div className="pt-4">
                <p
                  className="text-[11px] font-semibold tracking-wide"
                  style={{ color: palette.accent }}
                >
                  Harvesting.Health · @{user.username}
                </p>
                <p
                  className="mt-1 font-display text-base italic leading-snug"
                  style={{ color: palette.ink }}
                >
                  {caption}
                </p>
                <div
                  className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono-tabular text-[10px]"
                  style={{ color: palette.sub }}
                >
                  {showStreakStamp && <span>Streak {user.streak_days} Hari</span>}
                  {showHealthStamp && <span>Health Bar {user.health_bar}%</span>}
                  {showPenaltyFreeStamp && <span>Bebas Denda</span>}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
