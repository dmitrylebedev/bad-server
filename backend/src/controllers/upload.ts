import { unlink } from 'fs'
import { NextFunction, Request, Response } from 'express'
import { constants } from 'http2'
import path from 'path'
import sharp from 'sharp'
import { MIN_UPLOAD_SIZE } from '../config'
import BadRequestError from '../errors/bad-request-error'

const removeTempFile = (filePath?: string) => {
    if (!filePath) {
        return
    }
    unlink(filePath, () => undefined)
}

export const uploadFile = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    if (!req.file) {
        return next(new BadRequestError('Файл не загружен'))
    }

    try {
        if (req.file.size < MIN_UPLOAD_SIZE) {
            removeTempFile(req.file.path)
            return next(new BadRequestError('Файл слишком маленький'))
        }

        const metadata = await sharp(req.file.path).metadata()
        if (!metadata.width || !metadata.height || !metadata.format) {
            removeTempFile(req.file.path)
            return next(new BadRequestError('Некорректное изображение'))
        }

        const fileName = process.env.UPLOAD_PATH
            ? `/${process.env.UPLOAD_PATH}/${req.file.filename}`
            : `/${req.file.filename}`
        return res.status(constants.HTTP_STATUS_CREATED).send({
            fileName,
            originalName: path.basename(req.file.originalname).slice(0, 200),
        })
    } catch (_error) {
        removeTempFile(req.file.path)
        return next(new BadRequestError('Некорректное изображение'))
    }
}

export default {}
