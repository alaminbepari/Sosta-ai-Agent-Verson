export const SOSTAAI_WEB_MANIFEST = {
  id: '/',
  name: 'SostaAI',
  short_name: 'SostaAI',
  description:
    'SostaAI — Affordable all-in-one AI workspace for multi-model chat, writing, coding, Image Studio, and Video Studio.',
  lang: 'en',
  dir: 'ltr',
  theme_color: '#ffffff',
  background_color: '#ffffff',
  display: 'standalone',
  display_override: ['standalone', 'minimal-ui'],
  orientation: 'portrait-primary',
  start_url: '/',
  scope: '/',
  prefer_related_applications: false,
  categories: ['productivity', 'utilities'],
  launch_handler: {
    client_mode: ['navigate-existing', 'auto'],
  },
  share_target: {
    action: '/?share=1',
    method: 'GET',
    params: {
      title: 'title',
      text: 'text',
      url: 'url',
    },
  },
  icons: [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-icon-1024x1024.png',
      sizes: '1024x1024',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
  shortcuts: [
    {
      name: 'New Chat',
      short_name: 'Chat',
      description: 'Start a fresh multi-model AI conversation',
      url: '/?view=chat',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Image Studio',
      short_name: 'Images',
      description: 'Generate and edit studio visuals',
      url: '/?view=images',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Video Studio',
      short_name: 'Videos',
      description: 'Generate cinematic AI videos',
      url: '/?view=videos',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
  ],
} as const;
