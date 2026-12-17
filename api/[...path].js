import { app, initializeBackend } from '../server.js'

export default async function handler(req, res) {
  try {
    await initializeBackend()
    return app(req, res)
  } catch (error) {
    if (error.code === 'MISSING_MONGODB_URI') console.error('API startup failed: MONGODB_URI is missing')
    else if (error.code === 'INVALID_MONGODB_URI') console.error('API startup failed: configure a valid MongoDB Atlas MONGODB_URI')
    else if (error.code === 'MISSING_JWT_SECRET') console.error('API startup failed: JWT_SECRET is missing')
    else console.error(`API startup failed: ${error.name || 'Error'}`)
    return res.status(503).json({ error: 'Service temporarily unavailable. Check backend configuration.' })
  }
}
