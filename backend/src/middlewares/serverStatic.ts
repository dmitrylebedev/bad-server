import { NextFunction, Request, Response } from 'express'
import fs from 'fs'
import path from 'path'
import resolveInside from '../utils/safePath'

export default function serveStatic(baseDir: string) {
    const resolvedBase = path.resolve(baseDir)

    return (req: Request, res: Response, next: NextFunction) => {
        let decodedPath = req.path
        try {
            decodedPath = decodeURIComponent(req.path)
        } catch {
            return next()
        }

        const filePath = resolveInside(resolvedBase, `.${decodedPath}`)
        if (!filePath) {
            return next()
        }

        fs.access(filePath, fs.constants.F_OK, (err) => {
            if (err) {
                return next()
            }
            return res.sendFile(filePath, (sendErr) => {
                if (sendErr) {
                    next(sendErr)
                }
            })
        })
    }
}
