import path from 'path'

export default function resolveInside(baseDir: string, targetPath: string) {
    const resolvedBase = path.resolve(baseDir)
    const resolvedTarget = path.resolve(baseDir, targetPath)
    const relative = path.relative(resolvedBase, resolvedTarget)

    if (
        relative.startsWith('..') ||
        path.isAbsolute(relative) ||
        relative.includes(`..${path.sep}`)
    ) {
        return null
    }

    return resolvedTarget
}
