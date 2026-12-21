import { NextFunction, Request, Response } from 'express'
import mongoose from 'mongoose'
import { MAX_PAGE_SIZE, MAX_SEARCH_LENGTH } from '../config'
import BadRequestError from '../errors/bad-request-error'
import NotFoundError from '../errors/not-found-error'
import Order from '../models/order'
import User from '../models/user'
import escapeRegExp from '../utils/escapeRegExp'
import { asDate, asFiniteNumber, asPositiveInt, asString } from '../utils/query'
import sanitizeText from '../utils/sanitizeText'

const SORT_FIELDS = new Set([
    'createdAt',
    'totalAmount',
    'orderCount',
    'name',
    'lastOrderDate',
])

export const getCustomers = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const page = asPositiveInt(req.query.page, 1, 1000)
        const limit = asPositiveInt(req.query.limit, 10, MAX_PAGE_SIZE)
        const sortField = asString(req.query.sortField) || 'createdAt'
        const sortOrder = asString(req.query.sortOrder) || 'desc'
        const registrationDateFrom = asDate(req.query.registrationDateFrom)
        const registrationDateTo = asDate(req.query.registrationDateTo)
        const lastOrderDateFrom = asDate(req.query.lastOrderDateFrom)
        const lastOrderDateTo = asDate(req.query.lastOrderDateTo)
        const totalAmountFrom = asFiniteNumber(req.query.totalAmountFrom)
        const totalAmountTo = asFiniteNumber(req.query.totalAmountTo)
        const orderCountFrom = asFiniteNumber(req.query.orderCountFrom)
        const orderCountTo = asFiniteNumber(req.query.orderCountTo)
        const search = asString(req.query.search)

        if (req.query.search !== undefined && search === undefined) {
            return next(new BadRequestError('Некорректный поисковый запрос'))
        }

        type DateRange = { $gte?: Date; $lte?: Date }
        type NumberRange = { $gte?: number; $lte?: number }
        const filters: {
            createdAt?: DateRange
            lastOrderDate?: DateRange
            totalAmount?: NumberRange
            orderCount?: NumberRange
            $or?: Array<Record<string, unknown>>
        } = {}

        if (registrationDateFrom) {
            filters.createdAt = mongoose.trusted({
                ...filters.createdAt,
                $gte: registrationDateFrom,
            })
        }

        if (registrationDateTo) {
            const endOfDay = new Date(registrationDateTo)
            endOfDay.setHours(23, 59, 59, 999)
            filters.createdAt = mongoose.trusted({
                ...filters.createdAt,
                $lte: endOfDay,
            })
        }

        if (lastOrderDateFrom) {
            filters.lastOrderDate = mongoose.trusted({
                ...filters.lastOrderDate,
                $gte: lastOrderDateFrom,
            })
        }

        if (lastOrderDateTo) {
            const endOfDay = new Date(lastOrderDateTo)
            endOfDay.setHours(23, 59, 59, 999)
            filters.lastOrderDate = mongoose.trusted({
                ...filters.lastOrderDate,
                $lte: endOfDay,
            })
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

        if (orderCountFrom !== undefined) {
            filters.orderCount = mongoose.trusted({
                ...filters.orderCount,
                $gte: orderCountFrom,
            })
        }

        if (orderCountTo !== undefined) {
            filters.orderCount = mongoose.trusted({
                ...filters.orderCount,
                $lte: orderCountTo,
            })
        }

        if (search) {
            const safeSearch = escapeRegExp(search.slice(0, MAX_SEARCH_LENGTH))
            const searchRegex = new RegExp(safeSearch, 'i')
            const orders = await Order.find(
                {
                    deliveryAddress: searchRegex,
                },
                '_id'
            )

            const orderIds = orders.map((order) => order._id)

            filters.$or = [
                { name: searchRegex },
                { lastOrder: mongoose.trusted({ $in: orderIds }) },
            ]
        }

        const sort: { [key: string]: 1 | -1 } = {}
        const safeSortField = SORT_FIELDS.has(sortField)
            ? sortField
            : 'createdAt'
        sort[safeSortField] = sortOrder === 'desc' ? -1 : 1

        const options = {
            sort,
            skip: (page - 1) * limit,
            limit,
        }

        const users = await User.find(filters, null, options).populate([
            'orders',
            {
                path: 'lastOrder',
                populate: {
                    path: 'products',
                },
            },
            {
                path: 'lastOrder',
                populate: {
                    path: 'customer',
                },
            },
        ])

        const totalUsers = await User.countDocuments(filters)
        const totalPages = Math.ceil(totalUsers / limit)

        res.status(200).json({
            customers: users,
            pagination: {
                totalUsers,
                totalPages,
                currentPage: page,
                pageSize: limit,
            },
        })
    } catch (error) {
        next(error)
    }
}

export const getCustomerById = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const user = await User.findById(req.params.id).populate([
            'orders',
            'lastOrder',
        ])
        res.status(200).json(user)
    } catch (error) {
        next(error)
    }
}

export const updateCustomer = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { name, email, phone } = req.body
        const updates: { name?: string; email?: string; phone?: string } = {}
        if (typeof name === 'string') {
            updates.name = sanitizeText(name)
        }
        if (typeof email === 'string') {
            updates.email = email
        }
        if (typeof phone === 'string') {
            updates.phone = phone
        }

        const updatedUser = await User.findByIdAndUpdate(
            req.params.id,
            updates,
            {
                new: true,
                runValidators: true,
            }
        )
            .orFail(
                () =>
                    new NotFoundError(
                        'Пользователь по заданному id отсутствует в базе'
                    )
            )
            .populate(['orders', 'lastOrder'])
        res.status(200).json(updatedUser)
    } catch (error) {
        next(error)
    }
}

export const deleteCustomer = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const deletedUser = await User.findByIdAndDelete(req.params.id).orFail(
            () =>
                new NotFoundError(
                    'Пользователь по заданному id отсутствует в базе'
                )
        )
        res.status(200).json(deletedUser)
    } catch (error) {
        next(error)
    }
}
