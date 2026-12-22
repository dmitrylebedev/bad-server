import crypto from 'crypto'
import { NextFunction, Request, Response } from 'express'
import ForbiddenError from '../errors/forbidden-error'

export const CSRF_COOKIE = '_csrf'
export const CSRF_HEADER = 'x-csrf-token'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

const createToken = () => crypto.randomBytes(32).toString('hex')

const tokensMatch = (left: string, right: string) => {
    const leftBuffer = Buffer.from(left)
    const rightBuffer = Buffer.from(right)
    return (
        leftBuffer.length === rightBuffer.length &&
        crypto.timingSafeEqual(leftBuffer, rightBuffer)
    )
}

export const issueCsrfToken = (_req: Request, res: Response) => {
    const csrfToken = createToken()
    res.cookie(CSRF_COOKIE, csrfToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
    })
    res.status(200).json({ csrfToken })
}

export const csrfProtection = (
    req: Request,
    _res: Response,
    next: NextFunction
) => {
    if (SAFE_METHODS.has(req.method)) {
        return next()
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE]
    const headerToken = req.header('X-CSRF-Token')

    if (
        typeof cookieToken !== 'string' ||
        typeof headerToken !== 'string' ||
        !tokensMatch(cookieToken, headerToken)
    ) {
        return next(new ForbiddenError('Невалидный CSRF-токен'))
    }

    return next()
}
