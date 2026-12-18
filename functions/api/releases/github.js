import { serveRelease } from '../../../server/release-feed.js'

export const onRequest = context => serveRelease(context, 'github')
