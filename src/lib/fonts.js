import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/cormorant-garamond/700.css'
import '@fontsource/cormorant-garamond/500-italic.css'
import '@fontsource/cormorant-garamond/600-italic.css'
import '@fontsource/manrope/400.css'
import '@fontsource/manrope/500.css'
import '@fontsource/manrope/600.css'
import '@fontsource/manrope/700.css'
import '@fontsource/manrope/800.css'
import '@fontsource/pinyon-script/400.css'

let ready
/** Canvas drawing needs fonts fully loaded first, or it silently falls back. */
export function ensureFonts() {
  if (!ready) {
    const sample = "Christmas Under the Stars I'll Be There! CBGSA 0123456789 CUS-"
    const specs = [
      '600 40px "Cormorant Garamond"',
      '700 40px "Cormorant Garamond"',
      'italic 500 40px "Cormorant Garamond"',
      'italic 600 40px "Cormorant Garamond"',
      '500 40px "Manrope"',
      '600 40px "Manrope"',
      '700 40px "Manrope"',
      '800 40px "Manrope"',
      '400 40px "Pinyon Script"',
    ]
    ready = Promise.all(specs.map((s) => document.fonts.load(s, sample).catch(() => null)))
      .then(() => document.fonts.ready)
  }
  return ready
}
