import { ErrorRequestHandler } from 'express'

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err?.type === 'entity.too.large' || err?.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).send({ message: 'Слишком большой объём данных' })
    }

    const statusCode = err.statusCode || 500
    const message =
        statusCode === 500 ? 'На сервере произошла ошибка' : err.message
    console.log(err)

    return res.status(statusCode).send({ message })
}

export default errorHandler
