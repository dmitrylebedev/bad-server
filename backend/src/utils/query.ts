export const asString = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined

export const asPositiveInt = (
    value: unknown,
    fallback: number,
    max: number
): number => {
    const parsed = Number(asString(value) ?? value)
    if (!Number.isFinite(parsed) || parsed < 1) {
        return fallback
    }
    return Math.min(Math.floor(parsed), max)
}

export const asFiniteNumber = (value: unknown): number | undefined => {
    const raw = asString(value)
    if (raw === undefined || raw.trim() === '') {
        return undefined
    }
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : undefined
}

export const asDate = (value: unknown): Date | undefined => {
    const raw = asString(value)
    if (!raw) {
        return undefined
    }
    const date = new Date(raw)
    return Number.isNaN(date.getTime()) ? undefined : date
}
