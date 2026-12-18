import { BRAND } from './brand';

export type ProductId = 'folhas' | 'zafira';

export interface Vec3Tuple {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ProductSpec {
  readonly id: ProductId;
  readonly meshId: string;
  readonly modelUrl: string;
  readonly name: string;
  readonly shortName: string;
  readonly line: string;
  readonly category: string;
  readonly finish: string;
  readonly material: string;
  readonly dimensionsLabel: string;
  readonly dimensionsMetric: {
    readonly width: number;
    readonly depth: number;
    readonly height: number;
  };
  readonly weightApprox: string;
  readonly reliefSummary: string;
  readonly opticalSummary: string;
  readonly careInstructions: string;
  readonly actIndex: number;
  readonly worldPosition: Vec3Tuple;
  readonly worldRotationY: number;
  readonly surfaceY: number;
  readonly inspectorLiftY: number;
  readonly boundingRadius: number;
  readonly inspectorCameraOffset: Vec3Tuple;
  readonly hotspotLabel: string;
  readonly chapterScrollT: number;
}

export const PRODUCTS: Record<ProductId, ProductSpec> = {
  folhas: {
    id: 'folhas',
    meshId: 'HERO_CentroMesa_Folhas',
    modelUrl: '/models/hero_folhas.glb',
    name: 'Centro de Mesa Folhas',
    shortName: 'Folhas',
    line: 'Linha Folhas',
    category: 'Centro de Mesa · Sem Pé',
    finish: 'Natural (Verde-Água Reciclado)',
    material: '100% Vidro Reciclado · Soda-Cal Natural',
    dimensionsLabel: 'Ø 39,0 cm × 9,5 cm (A)',
    dimensionsMetric: {
      width: 0.39,
      depth: 0.39,
      height: 0.095,
    },
    weightApprox: '2,35 kg',
    reliefSummary:
      '24 pétalas radiais (12 folhas botânicas maiores com nervuras de samambaia gravadas no verso alternadas com 12 pétalas lisas intercaladas) convergindo em medalhão central liso (Ø 3,1 cm) e coroa acetinada.',
    opticalSummary:
      'Topo interno polido de alto brilho refratando as nervuras foscas da face inferior; paredes finas quase translúcidas evoluindo para verde-água denso nas bordas recortadas, com cáusticas radiais em leque.',
    careInstructions: BRAND.careInstructions,
    actIndex: 2,
    worldPosition: { x: 0.0, y: 0.76, z: -8.6 },
    worldRotationY: 0.26,
    surfaceY: 0.76,
    inspectorLiftY: 0.25,
    boundingRadius: 0.215,
    inspectorCameraOffset: { x: 0.36, y: 0.24, z: 0.42 },
    hotspotLabel: 'Explorar em 3D',
    chapterScrollT: 0.38,
  },
  zafira: {
    id: 'zafira',
    meshId: 'HERO_Travessa_Zafira',
    modelUrl: '/models/hero_zafira.glb',
    name: 'Travessa Retangular com Pé Zafira',
    shortName: 'Zafira',
    line: 'Linha Zafira',
    category: 'Travessa com Pedestal',
    finish: 'Natural (Verde-Água Reciclado)',
    material: '100% Vidro Reciclado · Soda-Cal Natural',
    dimensionsLabel: '32,0 cm (C) × 17,0 cm (L) × 10,0 cm (A)',
    dimensionsMetric: {
      width: 0.32,
      depth: 0.17,
      height: 0.10,
    },
    weightApprox: '1,42 kg',
    reliefSummary:
      'Bandeja retangular com laterais inclinadas cobertas no verso por malha densa de losangos facetados em relevo, junção circular concêntrica espessa e pedestal campânula acinturado com 52 caneluras verticais.',
    opticalSummary:
      'Refração nítida das pirâmides facetadas através do plano superior liso, anel central em verde-esmeralda profundo pela espessura da coluna, micro-bolhas esparsas autênticas e cáusticas estriadas sob a base.',
    careInstructions: BRAND.careInstructions,
    actIndex: 3,
    worldPosition: { x: 4.55, y: 0.84, z: -15.4 },
    worldRotationY: -0.52,
    surfaceY: 0.84,
    inspectorLiftY: 0.24,
    boundingRadius: 0.195,
    inspectorCameraOffset: { x: -0.34, y: 0.20, z: 0.36 },
    hotspotLabel: 'Explorar em 3D',
    chapterScrollT: 0.66,
  },
};

export const PRODUCT_LIST: readonly ProductSpec[] = [PRODUCTS.folhas, PRODUCTS.zafira];

export interface ChapterSpec {
  readonly id: number;
  readonly code: string;
  readonly label: string;
  readonly scrollT: number;
}

export const CHAPTERS: readonly ChapterSpec[] = [
  { id: 0, code: '01', label: 'Galeria', scrollT: 0.12 },
  { id: 1, code: '02', label: 'Folhas', scrollT: 0.38 },
  { id: 2, code: '03', label: 'Zafira', scrollT: 0.66 },
  { id: 3, code: '04', label: 'Manifesto', scrollT: 0.94 },
];
