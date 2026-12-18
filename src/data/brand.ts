export const PENDING_CONFIRMATION = 'PENDING_CONFIRMATION' as const;

export interface GalleryFrameSpec {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly subtitle: string;
  readonly caption: string;
  readonly metric: string;
}

export const BRAND = {
  name: 'Vitazza',
  event: 'ABUP 2027',
  tagline: 'Vidro 100% Reciclado · Economia Circular Brasileira',
  location: 'Mogi das Cruzes · SP',
  originDescription:
    'Indústria brasileira de utilidades domésticas e decoração em vidro sustentável, produzindo a partir de cacos de vidro 100% reciclados em parceria com cooperativas de reciclagem.',
  siteUrl: 'https://vitazza.com.br',
  storeUrl: 'https://loja.vitazza.com.br',
  instagramHandle: '@vitazza_oficial',
  instagramUrl: 'https://www.instagram.com/vitazza_oficial/',
  whatsappB2B: '+55 (11) 96592-0053',
  whatsappB2BDigits: '5511965920053',
  whatsappB2BUrl:
    'https://wa.me/5511965920053?text=Ol%C3%A1!%20Gostaria%20de%20solicitar%20o%20Cat%C3%A1logo%20B2B%20Vitazza%20ABUP%202027.',
  catalogQrUrl:
    'https://wa.me/5511965920053?text=Ol%C3%A1!%20Gostaria%20de%20solicitar%20o%20Cat%C3%A1logo%20B2B%20Vitazza%20ABUP%202027.',
  careInstructions:
    'Evitar fogo direto e choques térmicos bruscos. Em linhas da marca com tampa plástica (potes e tigelas), não levar a tampa ao forno ou micro-ondas.',
  portfolioCategories: [
    'Boleiras',
    'Queijeiras',
    'Centros de Mesa',
    'Saladeiras',
    'Tigelas',
    'Fruteiras',
    'Potiches',
    'Assadeiras',
    'Terrinas',
    'Vasos Decorativos',
  ] as const,
  portfolioLines: [
    'Pétalas de Jasmim',
    'Flor de Lírio',
    'Oceani',
    'Laguna',
    'Folhas',
    'Zafira',
    'Bico de Jaca',
  ] as const,
  galleryFrames: [
    {
      id: 'coleta',
      index: '01',
      title: 'Coleta & Cooperativas',
      subtitle: 'Cadeia Circular Real',
      caption:
        'Cacos de vidro pós-consumo selecionados em parceria com cooperativas brasileiras, transformando resíduo mineral em matéria-prima nobre.',
      metric: '100% Caco Reciclado',
    },
    {
      id: 'forno',
      index: '02',
      title: 'Forno & Fusão',
      subtitle: 'Mogi das Cruzes · SP',
      caption:
        'Fusão de alta eficiência energética com menor temperatura de vitrificação e redução real de emissões atmosféricas na produção industrial.',
      metric: 'Menor Emissão de CO₂',
    },
    {
      id: 'molde',
      index: '03',
      title: 'Molde & Design',
      subtitle: '100% Vidro Reciclado · Natural',
      caption:
        'Prensagem de precisão em moldes gravados que preservam o tom verde-água autêntico do óxido de ferro natural, sem pigmentação artificial.',
      metric: 'Tonalidade Natural',
    },
    {
      id: 'casa',
      index: '04',
      title: 'Casa Brasileira',
      subtitle: 'Mesa Posta & Arquitetura',
      caption:
        'Peças esculturais que atravessam gerações — da mesa de jantar ao aparador, integrando luz tropical, pedra natural e madeira brasileira.',
      metric: 'Coleção ABUP 2027',
    },
  ] as readonly GalleryFrameSpec[],
} as const;
