import { existsSync, mkdirSync, rename } from 'fs'
import { basename } from 'path'
import BadRequestError from '../errors/bad-request-error'
import resolveInside from './safePath'

const SAFE_FILE_NAME = /^[A-Za-z0-9._-]+$/

function movingFile(imagePath: string, from: string, to: string) {
    const fileName = basename(imagePath)
    if (!SAFE_FILE_NAME.test(fileName)) {
        throw new BadRequestError('Некорректное имя файла')
    }

    const imagePathTemp = resolveInside(from, fileName)
    const imagePathPermanent = resolveInside(to, fileName)

    if (!imagePathTemp || !imagePathPermanent) {
        throw new BadRequestError('Некорректный путь к файлу')
    }

    mkdirSync(to, { recursive: true })
    if (!existsSync(imagePathTemp)) {
        throw new BadRequestError('Ошибка при сохранении файла')
    }

    rename(imagePathTemp, imagePathPermanent, (err) => {
        if (err) {
            throw new Error('Ошибка при сохранении файла')
        }
    })
}

export function resolvePublicFile(publicDir: string, fileName: string) {
    const safeName = fileName.replace(/^\/+/, '')
    return resolveInside(publicDir, safeName)
}

export default movingFile
