type CacheEntry = {
    expiresAt: number
    payload: unknown
}

const cache = new Map<string, CacheEntry>()
const TTL_MS = 30_000

export const getProductCache = (key: string) => {
    const entry = cache.get(key)
    if (!entry) {
        return null
    }
    if (entry.expiresAt < Date.now()) {
        cache.delete(key)
        return null
    }
    return entry.payload
}

export const setProductCache = (key: string, payload: unknown) => {
    cache.set(key, { payload, expiresAt: Date.now() + TTL_MS })
}

export const clearProductCache = () => {
    cache.clear()
}
