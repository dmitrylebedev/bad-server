import { unlink } from 'fs'
import mongoose, { Document } from 'mongoose'
import { join } from 'path'
import { resolvePublicFile } from '../utils/movingFile'

export interface IFile {
    fileName: string
    originalName: string
}

export interface IProduct extends Document {
    title: string
    image: IFile
    category: string
    description: string
    price: number
}

const cardsSchema = new mongoose.Schema<IProduct>(
    {
        title: {
            type: String,
            unique: true,
            required: [true, 'Поле "title" должно быть заполнено'],
            minlength: [2, 'Минимальная длина поля "title" - 2'],
            maxlength: [30, 'Максимальная длина поля "title" - 30'],
        },
        image: {
            fileName: {
                type: String,
                required: [true, 'Поле "image.fileName" должно быть заполнено'],
                maxlength: [200, 'Слишком длинное имя файла'],
            },
            originalName: {
                type: String,
                maxlength: [200, 'Слишком длинное имя файла'],
            },
        },
        category: {
            type: String,
            required: [true, 'Поле "category" должно быть заполнено'],
            maxlength: [50, 'Максимальная длина поля "category" - 50'],
        },
        description: {
            type: String,
            maxlength: [1000, 'Максимальная длина поля "description" - 1000'],
        },
        price: {
            type: Number,
            default: null,
        },
    },
    { versionKey: false }
)

cardsSchema.index({ title: 'text' })

const publicDir = join(__dirname, '../public')

cardsSchema.pre('findOneAndUpdate', async function deleteOldImage() {
    // @ts-ignore
    const updateImage = this.getUpdate().$set?.image
    const docToUpdate = await this.model.findOne(this.getQuery())
    if (updateImage && docToUpdate?.image?.fileName) {
        const filePath = resolvePublicFile(
            publicDir,
            docToUpdate.image.fileName
        )
        if (filePath) {
            unlink(filePath, (err) => console.log(err))
        }
    }
})

cardsSchema.post('findOneAndDelete', async (doc: IProduct) => {
    if (!doc?.image?.fileName) {
        return
    }
    const filePath = resolvePublicFile(publicDir, doc.image.fileName)
    if (filePath) {
        unlink(filePath, (err) => console.log(err))
    }
})

export default mongoose.model<IProduct>('product', cardsSchema)
