import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { LIBRARY_FILES, loadLibrary } from '../library/schema.mjs'
import { optimizerApiFiles } from './scripts/optimizer-api.mjs'

const siteDir = path.dirname(fileURLToPath(import.meta.url))
const libraryDir = path.resolve(siteDir, process.env.LIBRARY_DIR ?? '../library')

function buildLibraryStats({ categories, prompts, lessons }) {
  const courseLessons = lessons.filter((l) => l.track === 'course')
  const patternLessons = lessons.filter((l) => l.track === 'pattern')
  return {
    promptCount: prompts.length,
    categoryCount: categories.length,
    textCategoryCount: categories.filter((c) => c.kind === 'text').length,
    imageCategoryCount: categories.filter((c) => c.kind === 'image').length,
    userPromptCount: prompts.filter((p) => p.target === 'basic-user').length,
    systemPromptCount: prompts.filter((p) => p.target === 'basic-system').length,
    imagePromptCount: prompts.filter((p) => p.target === 'image-text2image').length,
    lessonCount: lessons.length,
    courseLessonCount: courseLessons.length,
    patternLessonCount: patternLessons.length
  }
}

const virtualModules = {
  'virtual:library/prompts': ({ categories, prompts }) =>
    `export const categories = ${JSON.stringify(categories)}\nexport const prompts = ${JSON.stringify(prompts)}\n`,
  'virtual:library/lessons': ({ lessons }) => `export const lessons = ${JSON.stringify(lessons)}\n`,
  'virtual:library/stats': (lib) =>
    `export const libraryStats = ${JSON.stringify(buildLibraryStats(lib))}\n`
}

// Validates ../library at build start, serves it to the pages as virtual modules,
// injects live library counts into HTML meta tags, and writes optimizer API JSON files.
function promptLibrary() {
  let library

  return {
    name: 'prompt-library',
    buildStart() {
      library = loadLibrary(libraryDir)
    },
    transformIndexHtml(html) {
      if (!library) library = loadLibrary(libraryDir)
      const stats = buildLibraryStats(library)
      return html
        .replace(/%PROMPT_COUNT%/g, String(stats.promptCount))
        .replace(/%LESSON_COUNT%/g, String(stats.lessonCount))
    },
    resolveId(id) {
      return id in virtualModules ? `\0${id}` : undefined
    },
    load(id) {
      const render = id.startsWith('\0') ? virtualModules[id.slice(1)] : undefined
      if (!render) return undefined
      for (const file of LIBRARY_FILES) this.addWatchFile(path.join(libraryDir, file))
      library = loadLibrary(libraryDir)
      return render(library)
    },
    generateBundle() {
      for (const { fileName, data } of optimizerApiFiles(library)) {
        this.emitFile({ type: 'asset', fileName, source: JSON.stringify(data) })
      }
      this.emitFile({
        type: 'asset',
        fileName: 'api/public/stats.json',
        source: JSON.stringify(buildLibraryStats(library))
      })
    }
  }
}

export default defineConfig({
  plugins: [promptLibrary()],
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(siteDir, 'index.html'),
        library: path.resolve(siteDir, 'library/index.html'),
        learn: path.resolve(siteDir, 'learn/index.html'),
        guide: path.resolve(siteDir, 'guide/index.html'),
        skills: path.resolve(siteDir, 'skills/index.html'),
        styles: path.resolve(siteDir, 'styles/index.html')
      }
    }
  }
})
