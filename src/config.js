// ---------------------------------------------------------------
// Event details — edit here and every page, frame and ticket updates.
// ---------------------------------------------------------------
export const EVENT = {
  name: 'Christmas Under the Stars',
  organiser: 'CBGSA',
  organiserFull: "Department of Cell Biology and Genetics Students' Association",
  university: 'University of Lagos',
  // Event start in Lagos time (WAT, UTC+1). Used for the home-page countdown.
  // Change 00:00 to the real start time, e.g. '2026-12-15T17:00:00+01:00'.
  dateISO: '2026-12-15T16:00:00+01:00',
  dateLong: 'Tuesday, 15 December 2026',
  dateShort: '15 . 12 . 2026',
  // Optional: shown on the home page when filled in, e.g. venue: 'Faculty of Science Quadrangle', time: '5:00 PM'
  venue: '',
  time: '4:00 PM',
  hashtag: '#ChristmasUnderTheStars',
  // Optional: put your logo file in /public (e.g. /public/cbgsa-logo.png) and set the path
  // here to show it in the site header. Leave empty to use the text mark.
  logo: '/cbgsa-logo.jpg',
}

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const SUPABASE_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
