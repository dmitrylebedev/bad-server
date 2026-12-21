import { NextFunction, Request, Response } from 'express'
import mongoose, { PipelineStage, Error as MongooseError, Types } from 'mongoose'
import { MAX_PAGE_SIZE, MAX_SEARCH_LENGTH } from '../config'
import BadRequestError from '../errors/bad-request-error'
import NotFoundError from '../errors/not-found-error'
import Order, { IOrder, StatusType } from '../models/order'
import Product, { IProduct } from '../models/product'
import User from '../models/user'
import escapeRegExp from '../utils/escapeRegExp'
import { asDate, asFiniteNumber, asPositiveInt, asString } from '../utils/query'
import sanitizeText from '../utils/sanitizeText'

const SORT_FIELDS = new Set([
    'createdAt',
    'totalAmount',
    'orderNumber',
    'status',
])

export const getOrders = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const page = asPositiveInt(req.query.page, 1, 1000)
        const limit = asPositiveInt(req.query.limit, 10, MAX_PAGE_SIZE)
        const sortField = asString(req.query.sortField) || 'createdAt'
        const sortOrder = asString(req.query.sortOrder) || 'desc'
        const { status } = req.query
        const totalAmountFrom = asFiniteNumber(req.query.totalAmountFrom)
        const totalAmountTo = asFiniteNumber(req.query.totalAmountTo)
        const orderDateFrom = asDate(req.query.orderDateFrom)
        const orderDateTo = asDate(req.query.orderDateTo)
        const search = asString(req.query.search)

        if (status !== undefined && typeof status !== 'string') {
            return next(new BadRequestError('Некорректный статус заказа'))
        }
        if (
            typeof status === 'string' &&
            !Object.values(StatusType).includes(status as StatusType)
        ) {
            return next(new BadRequestError('Некорректный статус заказа'))
        }
        if (req.query.search !== undefined && search === undefined) {
            return next(new BadRequestError('Некорректный поисковый запрос'))
        }

        const filters: {
            status?: string
            totalAmount?: { $gte?: number; $lte?: number }
            createdAt?: { $gte?: Date; $lte?: Date }
            $or?: PipelineStage.Match['$match']['$or']
        } = {}

        if (typeof status === 'string') {
            filters.status = status
        }

        if (totalAmountFrom !== undefined) {
            filters.totalAmount = mongoose.trusted({
                ...filters.totalAmount,
                $gte: totalAmountFrom,
            })
        }

        if (totalAmountTo !== undefined) {
            filters.totalAmount = mongoose.trusted({
                ...filters.totalAmount,
                $lte: totalAmountTo,
            })
        }

        if (orderDateFrom) {
            filters.createdAt = mongoose.trusted({
                ...filters.createdAt,
                $gte: orderDateFrom,
            })
        }

        if (orderDateTo) {
            filters.createdAt = mongoose.trusted({
                ...filters.createdAt,
                $lte: orderDateTo,
            })
        }

        const aggregatePipeline: PipelineStage[] = [
            { $match: filters },
            {
                $lookup: {
                    from: 'products',
                    localField: 'products',
                    foreignField: '_id',
                    as: 'products',
                },
            },
            {
                $lookup: {
                    from: 'users',
                    localField: 'customer',
                    foreignField: '_id',
                    as: 'customer',
                },
            },
            { $unwind: '$customer' },
            { $unwind: '$products' },
        ]

        if (search) {
            const safeSearch = escapeRegExp(search.slice(0, MAX_SEARCH_LENGTH))
            const searchRegex = new RegExp(safeSearch, 'i')
            const searchNumber = Number(search)

            const searchConditions: PipelineStage.Match['$match']['$or'] = [
                { 'products.title': searchRegex },
            ]

            if (!Number.isNaN(searchNumber)) {
                searchConditions.push({ orderNumber: searchNumber })
            }

            aggregatePipeline.push({
                $match: {
                    $or: searchConditions,
                },
            })

            filters.$or = searchConditions
        }

        const sort: { [key: string]: 1 | -1 } = {}
        const safeSortField = SORT_FIELDS.has(sortField)
            ? sortField
            : 'createdAt'
        sort[safeSortField] = sortOrder === 'desc' ? -1 : 1

        aggregatePipeline.push(
            { $sort: sort },
            { $skip: (page - 1) * limit },
            { $limit: limit },
            {
                $group: {
                    _id: '$_id',
                    orderNumber: { $first: '$orderNumber' },
                    status: { $first: '$status' },
                    totalAmount: { $first: '$totalAmount' },
                    products: { $push: '$products' },
                    customer: { $first: '$customer' },
                    createdAt: { $first: '$createdAt' },
                },
            }
        )

        const orders = await Order.aggregate(aggregatePipeline)
        const totalOrders = await Order.countDocuments(filters)
        const totalPages = Math.ceil(totalOrders / limit)

        res.status(200).json({
            orders,
            pagination: {
                totalOrders,
                totalPages,
                currentPage: page,
                pageSize: limit,
            },
        })
    } catch (error) {
        next(error)
    }
}

export const getOrdersCurrentUser = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const userId = res.locals.user._id
        const search = asString(req.query.search)
        const page = asPositiveInt(req.query.page, 1, 1000)
        const limit = asPositiveInt(req.query.limit, 5, MAX_PAGE_SIZE)
        const options = {
            skip: (page - 1) * limit,
            limit,
        }

        if (req.query.search !== undefined && search === undefined) {
            return next(new BadRequestError('Некорректный поисковый запрос'))
        }

        const user = await User.findById(userId)
            .populate({
                path: 'orders',
                populate: [
                    {
                        path: 'products',
                    },
                    {
                        path: 'customer',
                    },
                ],
            })
            .orFail(
                () =>
                    new NotFoundError(
                        'Пользователь по заданному id отсутствует в базе'
                    )
            )

        let orders = user.orders as unknown as IOrder[]

        if (search) {
            const safeSearch = escapeRegExp(search.slice(0, MAX_SEARCH_LENGTH))
            const searchRegex = new RegExp(safeSearch, 'i')
            const searchNumber = Number(search)
            const products = await Product.find({ title: searchRegex })
            const productIds = products.map((product) => product._id)

            orders = orders.filter((order) => {
                const matchesProductTitle = (
                    order.products as unknown as IProduct[]
                ).some((product) =>
                    productIds.some((id) => id.equals(product._id))
                )
                const matchesOrderNumber =
                    !Number.isNaN(searchNumber) &&
                    order.orderNumber === searchNumber

                return matchesOrderNumber || matchesProductTitle
            })
        }

        const totalOrders = orders.length
        const totalPages = Math.ceil(totalOrders / limit)

        orders = orders.slice(options.skip, options.skip + options.limit)

        return res.send({
            orders,
            pagination: {
                totalOrders,
                totalPages,
                currentPage: page,
                pageSize: limit,
            },
        })
    } catch (error) {
        next(error)
    }
}

export const getOrderByNumber = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const order = await Order.findOne({
            orderNumber: Number(req.params.orderNumber),
        })
            .populate(['customer', 'products'])
            .orFail(
                () =>
                    new NotFoundError(
                        'Заказ по заданному id отсутствует в базе'
                    )
            )
        return res.status(200).json(order)
    } catch (error) {
        if (error instanceof MongooseError.CastError) {
            return next(new BadRequestError('Передан не валидный ID заказа'))
        }
        return next(error)
    }
}

export const getOrderCurrentUserByNumber = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    const userId = res.locals.user._id
    try {
        const order = await Order.findOne({
            orderNumber: Number(req.params.orderNumber),
        })
            .populate(['customer', 'products'])
            .orFail(
                () =>
                    new NotFoundError(
                        'Заказ по заданному id отсутствует в базе'
                    )
            )
        const customer = order.customer as unknown as { _id: Types.ObjectId }
        if (!customer._id.equals(userId)) {
            return next(
                new NotFoundError('Заказ по заданному id отсутствует в базе')
            )
        }
        return res.status(200).json(order)
    } catch (error) {
        if (error instanceof MongooseError.CastError) {
            return next(new BadRequestError('Передан не валидный ID заказа'))
        }
        return next(error)
    }
}

export const createOrder = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const basket: IProduct[] = []
        const products = await Product.find<IProduct>({})
        const userId = res.locals.user._id
        const { address, payment, phone, total, email, items, comment } =
            req.body

        if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
            return next(new BadRequestError('Некорректный список товаров'))
        }

        items.forEach((id: Types.ObjectId) => {
            const product = products.find((p) => p._id.equals(id))
            if (!product) {
                throw new BadRequestError(`Товар с id ${id} не найден`)
            }
            if (product.price === null) {
                throw new BadRequestError(`Товар с id ${id} не продается`)
            }
            return basket.push(product)
        })
        const totalBasket = basket.reduce((a, c) => a + c.price, 0)
        if (totalBasket !== total) {
            return next(new BadRequestError('Неверная сумма заказа'))
        }

        const newOrder = new Order({
            totalAmount: total,
            products: items,
            payment,
            phone,
            email,
            comment: typeof comment === 'string' ? sanitizeText(comment) : '',
            customer: userId,
            deliveryAddress:
                typeof address === 'string' ? sanitizeText(address) : address,
        })
        const populateOrder = await newOrder.populate(['customer', 'products'])
        await populateOrder.save()

        return res.status(200).json(populateOrder)
    } catch (error) {
        if (error instanceof MongooseError.ValidationError) {
            return next(new BadRequestError(error.message))
        }
        return next(error)
    }
}

export const updateOrder = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { status } = req.body
        const updatedOrder = await Order.findOneAndUpdate(
            { orderNumber: Number(req.params.orderNumber) },
            { status },
            { new: true, runValidators: true }
        )
            .orFail(
                () =>
                    new NotFoundError(
                        'Заказ по заданному id отсутствует в базе'
                    )
            )
            .populate(['customer', 'products'])
        return res.status(200).json(updatedOrder)
    } catch (error) {
        if (error instanceof MongooseError.ValidationError) {
            return next(new BadRequestError(error.message))
        }
        if (error instanceof MongooseError.CastError) {
            return next(new BadRequestError('Передан не валидный ID заказа'))
        }
        return next(error)
    }
}

export const deleteOrder = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const deletedOrder = await Order.findByIdAndDelete(req.params.id)
            .orFail(
                () =>
                    new NotFoundError(
                        'Заказ по заданному id отсутствует в базе'
                    )
            )
            .populate(['customer', 'products'])
        return res.status(200).json(deletedOrder)
    } catch (error) {
        if (error instanceof MongooseError.CastError) {
            return next(new BadRequestError('Передан не валидный ID заказа'))
        }
        return next(error)
    }
}
