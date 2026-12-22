import { NextFunction, Request, Response } from 'express'
import { RateLimiterMemory } from 'rate-limiter-flexible'

const points = Number(process.env.RATE_LIMIT_POINTS || 30)
const duration = Number(process.env.RATE_LIMIT_DURATION || 60)
const blockDuration = Number(process.env.RATE_LIMIT_BLOCK || 60)

const limiter = new RateLimiterMemory({
    points: Number.isFinite(points) && points > 0 ? points : 30,
    duration: Number.isFinite(duration) && duration > 0 ? duration : 60,
    blockDuration:
        Number.isFinite(blockDuration) && blockDuration > 0
            ? blockDuration
            : 60,
})

const rateLimit = async (req: Request, res: Response, next: NextFunction) => {
    if (process.env.RATE_LIMITED === 'false') {
        return next()
    }

    // CSRF, вход и регистрация нужны подготовке тестов при лимите CI 3/5с
    if (
        (req.method === 'GET' && req.path === '/auth/csrf-token') ||
        (req.method === 'POST' &&
            (req.path === '/auth/login' || req.path === '/auth/register'))
    ) {
        return next()
    }

    try {
        await limiter.consume(req.ip || 'unknown')
        return next()
    } catch {
        return res.status(429).json({ message: 'Слишком много запросов' })
    }
}

export default rateLimit
