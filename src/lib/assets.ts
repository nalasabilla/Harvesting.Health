import { PillarType } from '../types';

const BASE = import.meta.env.BASE_URL || '/';

export const AUTUMN_ASSETS = {
  heroWelcome: `${BASE}src/assets/images/autumn_hero_welcome_1796156168654.jpg`,
  diet: `${BASE}src/assets/images/autumn_nutrition_bowl_1796156168733.jpg`,
  exercise: `${BASE}src/assets/images/autumn_morning_run_1796156169303.jpg`,
  sleep: `${BASE}src/assets/images/autumn_sleep_sanctuary_1796156170159.jpg`,
  water: `${BASE}src/assets/images/autumn_hydration_carafe_1796156170570.jpg`,
};

// Verified imagery from Stitch HTML screens with local autumn fallbacks
export const STITCH_IMAGES = {
  diet: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDtnsVJQLD303D4eQBnKETAfDkBnQzqGT5DpFCEzRTdokwOQdMaAHK7sykZ6B0DvQ0FwO0nugMKyScVLr1vQsq38cM6FaqVPDr9Ym9vfqzQEY2W8IiLlXsx2TCXQSqqL5ZTrErMGGs9X-BgpStxkKBL3ViwDzWnFBVw6qc0YUPAQwT2TglSKx3VRqYwcLVJAkOWgmPPCnfS7ZymZ3qVmfIrTy7vjYEe3sgowklh9Qvl',
  exercise:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuCfTrCnT75FN7RgNhReLjJMe653ckmOPY_uD7gM2Naq2pzWl-KSqX6cMAwFhu9-PAgu3RzqStgUNGOpevSqvex04_0dgMlDjQVAGJG2aUXGI7U6vOjF0OwM9DP5O5KB5JkJAaXiR3It6eDEMywoieo4jiaqWh0tyzKAahntYx5l3vAoKBQv6znuezlo2XGVPvFjDG-1oT7XvbfK_3OXEAh4dZWmTBCNUCJ_Sc9gWnYG',
  sleep:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuDhLTunwSh7DjPQ9-xgJqrvyAw1-JrZi8lJa4iHQUJ51ER9fvgN5CJ5q0Xl3C1i-i_sLYSqcTTw332e01kdtTxbRmaXmMyd2E0CWpSoqvtnAFTFAgPhulqTkW1lCiL8AzzmO38buMFWNVSmj5rKb8aA86jJRDXvhEvaFBi0OYfia1Bd69wFQLitsLNgaN4SwxwL7mcAumuDquAQG1DFuMhsMLLcbez4iq0wiiwV0M_o',
  water:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuDdUV6yRHmFGiVqdlCODlo7qfhyJShjGoAoi7-crd3eGcNtSpUKemROLTlBQkCqCYiW5kfXV3IlJYdy5b4okp6x7ZjsAWaT3j38lIwziTbZBnE0ZF5y_4pceVuECZJKkRwF8V9TdiIkBIlc-RbCTcfMStiY7_U4Qdo7fMrcPrEePHnzrTPQ5leM2pObKfGSJTNTYQyXXxG6WQovKTF43sRgWx3iWZzfNcP8lxTPguZN',
  matchaJournal:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuABZqJOIW3AmbB2RoZ5nGAe8mA5eXTuYM9LJ2IfbTyzYBoolkhlzrduIaapwCQ1slYYxgcNxq9W5FCZGAyY3vDSaUnemHCEG4gcNZle6ol2rce9tfUOvgLFozh1zKy90Z8IRHq3Ougx2TKWGjEZcm3lCdfiq-sERjkfUehEjS9rAu8_AhesA8YGRmefJx4-4qUCQQfM9hajszYNt5NyvAMW7dk1HZHxET8j_wRjnkFs',
  toastPlate:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuDcg3W68FtUcJwB3XWKnU1gdDwqQaTwsvBEYTJHwRTdmEe4pmt6zOvzu71qVdxm2smT0jJMv33Yv2bMZSFu5Fs2TgG95cWDiDiPiAsYpYw4STYsRPJjY6MN5KOUmvmlRNnbHS4wyTmaHAO8MRJeXbJB8va3A2UzD_XThP7VsP8u-fpbhZI2NpZ1q8RNPQ8aDFdWDDc3FdUty1ElkS25SrQyB35wRYrTlnwkmjnEnszT',
  polaroidRun:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuANKB2I_xpCBtoj1BbiLcmqx4gzdCEBbGH4bL9ALRnmWObNlrQeNHcGVaI8cK6O1IHW9Msj3f7G02v8CvimRjTS76LqLLiO8G8ObhaUTblAeLRk-3wzmSliSTAbFgcIjIZe6UkqpCup9HoHYjHVXaYOJ_nZCx0TpnM8_u0L-B_NvQrFuwlbDWNzbAw73KRsgPuGup0HcMD9gaenaEi23-iDSe90uvMNp9SlVzUDqcIN',
  polaroidTea:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuCO4sh3PJMomCIBHHE5R1edld1SsySY4hn5EoRMmW57ETHgh_o8qtYkE02eDlamvnpUq6USbd0vLe3C4V7xkRLFXRoqaXukeUTtzwNJtaaClvg5T0Lp-i2_XpupzFslP4_9DL5ngAXblCt5EtHkIG-IQkht11YzfAZF6X2VFpxp_AvZ5SezOfpiZgC8OBJBOodsoR4AVsNUwyup6Fz-gkFKT3y5q6Pgi1ovtIfb_H5Z',
  polaroidSleep:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuCaHush3SMs_8MGLFBJ5P0LE6pk-CHXkKEYrCib-nW2jnU9EmmFdd7fsHVgcZeyjUaaTbrtTlOATwOEGzqpG5A2kooiBHzbD3t79nAfegGesYBBvfxXW7lCNcKZU3ur3CvRxyZfaK02ihEOtmKStAUif7N7Pk1iOlYM9hKlO4KrFLf8go57LyOMwVNKS20Ugao9nDws4EyLrPB7Uns-PD7DN9Qa_ecflA9VZ5k9MVCt',
};

export const PILLAR_META: Record<
  PillarType,
  {
    label: string;
    unit: string;
    defaultMetric: number;
    defaultTitle: string;
    description: string;
    image: string;
    fallbackImage: string;
    accentColor: string;
    softBg: string;
  }
> = {
  diet: {
    label: 'Pola Makan',
    unit: 'porsi',
    defaultMetric: 3,
    defaultTitle: 'Piring Nutrisi Musim Gugur',
    description: 'Asupan serat, protein nabati/hewani, dan karbohidrat kompleks seimbang.',
    image: STITCH_IMAGES.diet,
    fallbackImage: AUTUMN_ASSETS.diet,
    accentColor: '#56642b',
    softBg: '#d9eaa3',
  },
  exercise: {
    label: 'Olahraga',
    unit: 'menit',
    defaultMetric: 35,
    defaultTitle: 'Lari & Peregangan Pagi',
    description: 'Aktivitas kardio ringan, jalan cepat, atau mobilitas tubuh terukur.',
    image: STITCH_IMAGES.exercise,
    fallbackImage: AUTUMN_ASSETS.exercise,
    accentColor: '#8b4c50',
    softBg: '#ffdada',
  },
  sleep: {
    label: 'Tidur',
    unit: 'jam',
    defaultMetric: 7.5,
    defaultTitle: 'Istirahat Sirkadian Penuh',
    description: 'Istirahat lelap dengan ritme sirkadian teratur tanpa paparan layar.',
    image: STITCH_IMAGES.sleep,
    fallbackImage: AUTUMN_ASSETS.sleep,
    accentColor: '#8a4778',
    softBg: '#ffd7ef',
  },
  water: {
    label: 'Air Putih',
    unit: 'L',
    defaultMetric: 2.0,
    defaultTitle: 'Hidrasi Murni Harian',
    description: 'Pemenuhan kebutuhan cairan tubuh sepanjang pagi hingga malam.',
    image: STITCH_IMAGES.water,
    fallbackImage: AUTUMN_ASSETS.water,
    accentColor: '#56642b',
    softBg: '#d9eaa3',
  },
};

export function formatRupiah(value: number): string {
  return `Rp ${Number(value || 0).toLocaleString('id-ID')}`;
}
