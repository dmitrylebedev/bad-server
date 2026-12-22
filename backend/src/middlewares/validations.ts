import { Joi, celebrate } from 'celebrate'
import { Types } from 'mongoose'
import { MAX_SEARCH_LENGTH } from '../config'

// Безопасная проверка телефона: сначала длина и допустимые символы, без вложенных квантификаторов
export const phoneRegExp = /^\+?[\d\s()-]{10,20}$/

export enum PaymentType {
    Card = 'card',
    Online = 'online',
}

const objectId = Joi.string()
    .required()
    .custom((value, helpers) => {
        if (Types.ObjectId.isValid(value) && String(value).length === 24) {
            return value
        }
        return helpers.message({ custom: 'Невалидный id' })
    })

export const validateOrderBody = celebrate(
    {
        body: Joi.object()
            .keys({
                items: Joi.array()
                    .items(objectId)
                    .min(1)
                    .max(20)
                    .required()
                    .messages({
                        'array.empty': 'Не указаны товары',
                    }),
                payment: Joi.string()
                    .valid(...Object.values(PaymentType))
                    .required()
                    .messages({
                        'string.valid':
                            'Указано не валидное значение для способа оплаты, возможные значения - "card", "online"',
                        'string.empty': 'Не указан способ оплаты',
                    }),
                email: Joi.string().email().max(254).required().messages({
                    'string.empty': 'Не указан email',
                }),
                phone: Joi.string()
                    .required()
                    .max(20)
                    .pattern(phoneRegExp)
                    .messages({
                        'string.empty': 'Не указан телефон',
                        'string.pattern.base':
                            'Поле "phone" должно быть валидным телефоном.',
                    }),
                address: Joi.string().required().min(2).max(200).messages({
                    'string.empty': 'Не указан адрес',
                }),
                total: Joi.number().required().min(0).max(1_000_000).messages({
                    'string.empty': 'Не указана сумма заказа',
                }),
                comment: Joi.string().optional().allow('').max(500),
            })
            .unknown(false),
    },
    { stripUnknown: true }
)

export const validateProductBody = celebrate(
    {
        body: Joi.object()
            .keys({
                title: Joi.string().required().min(2).max(30).messages({
                    'string.min': 'Минимальная длина поля "name" - 2',
                    'string.max': 'Максимальная длина поля "name" - 30',
                    'string.empty': 'Поле "title" должно быть заполнено',
                }),
                image: Joi.object().keys({
                    fileName: Joi.string()
                        .required()
                        .max(200)
                        .pattern(/^\/?images\/[A-Za-z0-9._-]+$/),
                    originalName: Joi.string().required().max(200),
                }),
                category: Joi.string().required().max(50).messages({
                    'string.empty': 'Поле "category" должно быть заполнено',
                }),
                description: Joi.string().required().min(2).max(1000).messages({
                    'string.empty': 'Поле "description" должно быть заполнено',
                }),
                price: Joi.number().allow(null).min(0).max(1_000_000),
            })
            .unknown(false),
    },
    { stripUnknown: true }
)

export const validateProductUpdateBody = celebrate(
    {
        body: Joi.object()
            .keys({
                title: Joi.string().min(2).max(30).messages({
                    'string.min': 'Минимальная длина поля "name" - 2',
                    'string.max': 'Максимальная длина поля "name" - 30',
                }),
                image: Joi.object().keys({
                    fileName: Joi.string()
                        .required()
                        .max(200)
                        .pattern(/^\/?images\/[A-Za-z0-9._-]+$/),
                    originalName: Joi.string().required().max(200),
                }),
                category: Joi.string().max(50),
                description: Joi.string().min(2).max(1000),
                price: Joi.number().allow(null).min(0).max(1_000_000),
            })
            .unknown(false),
    },
    { stripUnknown: true }
)

export const validateObjId = celebrate({
    params: Joi.object().keys({
        productId: objectId,
    }),
})

export const validateCustomerId = celebrate({
    params: Joi.object().keys({
        id: objectId,
    }),
})

export const validateOrderNumber = celebrate({
    params: Joi.object().keys({
        orderNumber: Joi.string()
            .pattern(/^\d{1,10}$/)
            .required(),
    }),
})

export const validateOrderId = celebrate({
    params: Joi.object().keys({
        id: objectId,
    }),
})

export const validateUserBody = celebrate(
    {
        body: Joi.object()
            .keys({
                name: Joi.string().min(2).max(30).messages({
                    'string.min': 'Минимальная длина поля "name" - 2',
                    'string.max': 'Максимальная длина поля "name" - 30',
                }),
                password: Joi.string().min(6).max(64).required().messages({
                    'string.empty': 'Поле "password" должно быть заполнено',
                }),
                email: Joi.string()
                    .required()
                    .email()
                    .max(254)
                    .message('Поле "email" должно быть валидным email-адресом')
                    .messages({
                        'string.empty': 'Поле "email" должно быть заполнено',
                    }),
            })
            .unknown(false),
    },
    { stripUnknown: true }
)

export const validateAuthentication = celebrate(
    {
        body: Joi.object()
            .keys({
                email: Joi.string()
                    .required()
                    .email()
                    .max(254)
                    .message('Поле "email" должно быть валидным email-адресом')
                    .messages({
                        'string.required': 'Поле "email" должно быть заполнено',
                    }),
                password: Joi.string().required().max(64).messages({
                    'string.empty': 'Поле "password" должно быть заполнено',
                }),
            })
            .unknown(false),
    },
    { stripUnknown: true }
)

export const validateUserUpdateBody = celebrate(
    {
        body: Joi.object()
            .keys({
                name: Joi.string().min(2).max(30),
                email: Joi.string().email().max(254),
                phone: Joi.string().max(20).pattern(phoneRegExp).allow(''),
            })
            .unknown(false),
    },
    { stripUnknown: true }
)

export const validateOrderStatusBody = celebrate(
    {
        body: Joi.object()
            .keys({
                status: Joi.string()
                    .valid('cancelled', 'completed', 'new', 'delivering')
                    .required(),
            })
            .unknown(false),
    },
    { stripUnknown: true }
)

export const validateSearchQuery = celebrate({
    query: Joi.object()
        .keys({
            search: Joi.string().max(MAX_SEARCH_LENGTH).allow(''),
        })
        .unknown(true),
})
