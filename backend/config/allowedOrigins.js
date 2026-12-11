export const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:5000',
    'https://www.dandrepairshop.com',
    'https://dandrepairshop.com',
    'http://localhost:5173',
    'http://localhost:5174',
    'https://dicovisu.onrender.com',
    'http://raspchef-local:5001',
    'http://raspchef-local.local:5001',
    'http://192.168.200.38:5001',
    'http://raspserver-local:5001',
    'http://raspserver-local.local:5001',
    'http://192.168.200.30:5001',
]

// Extra origins from the environment (comma separated), e.g. a private preview host. Not stored in git.
if (process.env.EXTRA_ORIGINS) {
    allowedOrigins.push(...process.env.EXTRA_ORIGINS.split(',').map(o => o.trim()).filter(Boolean))
}
