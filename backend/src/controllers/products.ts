import { NextFunction, Request, Response } from 'express'
import { constants } from 'http2'
import { Error as MongooseError } from 'mongoose'
import { join } from 'path'
import { MAX_PRODUCT_PAGE_SIZE } from '../config'
import BadRequestError from '../errors/bad-request-error'
import ConflictError from '../errors/conflict-error'
import NotFoundError from '../errors/not-found-error'
import Product from '../models/product'
import movingFile from '../utils/movingFile'
import {
    clearProductCache,
    getProductCache,
    setProductCache,
} from '../utils/productCache'
import { asPositiveInt } from '../utils/query'
import sanitizeText from '../utils/sanitizeText'

const getProducts = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const page = asPositiveInt(req.query.page, 1, 1000)
        const limit = asPositiveInt(req.query.limit, 5, MAX_PRODUCT_PAGE_SIZE)
        const cacheKey = `products:${page}:${limit}`
        const cached = getProductCache(cacheKey)
        if (cached) {
            return res.send(cached)
        }

        const options = {
            skip: (page - 1) * limit,
            limit,
        }
        const products = await Product.find({}, null, options)
        const totalProducts = await Product.countDocuments({})
        const totalPages = Math.ceil(totalProducts / limit)
        const payload = {
            items: products,
            pagination: {
                totalProducts,
                totalPages,
                currentPage: page,
                pageSize: limit,
            },
        }
        setProductCache(cacheKey, payload)
        return res.send(payload)
    } catch (err) {
        return next(err)
    }
}

const createProduct = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { description, category, price, title, image } = req.body

        if (image) {
            movingFile(
                image.fileName,
                join(__dirname, `../public/${process.env.UPLOAD_PATH_TEMP}`),
                join(__dirname, `../public/${process.env.UPLOAD_PATH}`)
            )
        }

        const product = await Product.create({
            description: sanitizeText(description),
            image,
            category: sanitizeText(category),
            price,
            title: sanitizeText(title),
        })
        clearProductCache()
        return res.status(constants.HTTP_STATUS_CREATED).send(product)
    } catch (error) {
        if (error instanceof MongooseError.ValidationError) {
            return next(new BadRequestError(error.message))
        }
        if (error instanceof Error && error.message.includes('E11000')) {
            return next(
                new ConflictError('Товар с таким заголовком уже существует')
            )
        }
        return next(error)
    }
}

const updateProduct = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { productId } = req.params
        const { image } = req.body

        if (image) {
            movingFile(
                image.fileName,
                join(__dirname, `../public/${process.env.UPLOAD_PATH_TEMP}`),
                join(__dirname, `../public/${process.env.UPLOAD_PATH}`)
            )
        }

        const updates: Record<string, unknown> = {}
        if (typeof req.body.title === 'string') {
            updates.title = sanitizeText(req.body.title)
        }
        if (typeof req.body.description === 'string') {
            updates.description = sanitizeText(req.body.description)
        }
        if (typeof req.body.category === 'string') {
            updates.category = sanitizeText(req.body.category)
        }
        if (req.body.price !== undefined) {
            updates.price = req.body.price ? req.body.price : null
        }
        if (req.body.image) {
            updates.image = req.body.image
        }

        const product = await Product.findByIdAndUpdate(
            productId,
            { $set: updates },
            { runValidators: true, new: true }
        ).orFail(() => new NotFoundError('Нет товара по заданному id'))
        clearProductCache()
        return res.send(product)
    } catch (error) {
        if (error instanceof MongooseError.ValidationError) {
            return next(new BadRequestError(error.message))
        }
        if (error instanceof MongooseError.CastError) {
            return next(new BadRequestError('Передан не валидный ID товара'))
        }
        if (error instanceof Error && error.message.includes('E11000')) {
            return next(
                new ConflictError('Товар с таким заголовком уже существует')
            )
        }
        return next(error)
    }
}

const deleteProduct = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { productId } = req.params
        const product = await Product.findByIdAndDelete(productId).orFail(
            () => new NotFoundError('Нет товара по заданному id')
        )
        clearProductCache()
        return res.send(product)
    } catch (error) {
        if (error instanceof MongooseError.CastError) {
            return next(new BadRequestError('Передан не валидный ID товара'))
        }
        return next(error)
    }
}

export { createProduct, deleteProduct, getProducts, updateProduct }
