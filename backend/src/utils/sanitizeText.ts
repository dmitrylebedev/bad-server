import validator from 'validator'

export default function sanitizeText(value: string) {
    const withoutTags = value.replace(/<[^>]*>/g, '')
    return validator.escape(withoutTags).trim()
}
