import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  api: {
    projectId: '58ks4qdn',
    dataset: 'production',
  },
  // `pnpm deploy` publishes the Studio to https://esse-studios.sanity.studio
  studioHost: 'esse-studios',
  deployment: {
    appId: 'x7f2s1u3sfw2c5cio5mg7g4c',
    autoUpdates: true,
  },
})
