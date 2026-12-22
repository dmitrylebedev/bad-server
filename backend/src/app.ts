import { errors } from 'celebrate'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import 'dotenv/config'
import express, { json, urlencoded } from 'express'
import mongoose from 'mongoose'
import path from 'path'
import { BODY_LIMIT, DB_ADDRESS, ORIGIN_ALLOW } from './config'
import { csrfProtection } from './middlewares/csrf'
import errorHandler from './middlewares/error-handler'
import rateLimit from './middlewares/rate-limit'
import serveStatic from './middlewares/serverStatic'
import routes from './routes'

const { PORT = 3000 } = process.env
const app = express()

app.disable('x-powered-by')
app.set('trust proxy', 1)

mongoose.set('sanitizeFilter', true)

const corsOptions = {
    origin: ORIGIN_ALLOW,
    credentials: true,
}

app.use(cookieParser())
app.use(cors(corsOptions))
app.use(rateLimit)
app.use(serveStatic(path.join(__dirname, 'public')))
app.use(urlencoded({ extended: true, limit: BODY_LIMIT }))
app.use(json({ limit: BODY_LIMIT }))
app.use(csrfProtection)

app.options('*', cors(corsOptions))
app.use(routes)
app.use(errors())
app.use(errorHandler)

const bootstrap = async () => {
    try {
        await mongoose.connect(DB_ADDRESS)
        await app.listen(PORT, () => console.log('ok'))
    } catch (error) {
        console.error(error)
    }
}

bootstrap()
