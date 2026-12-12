/**
 * How a course's sections are timed, from the API's `timing` field
 * (older saved course objects only have `all_non_meeting`).
 *   scheduled: at least one section has fixed meeting times
 *   online:    online only (no set time, or every timed meeting online)
 *   tbd:       no section has a time yet (TBD, arranged, by approval)
 */
export function courseTiming(course) {
  if (course?.timing) return course.timing
  return course?.all_non_meeting ? 'tbd' : 'scheduled'
}

export const TIMING_BADGE = { tbd: 'Time TBD', online: 'Online' }
export const timingBadge = (course) => TIMING_BADGE[courseTiming(course)] || null

/** Selected courses that can't be placed on the calendar at all. */
export const unplaceable = (courses) => courses.filter((c) => courseTiming(c) === 'tbd' || (courseTiming(c) === 'online' && c.all_non_meeting))

export const UNPLACEABLE_TEXT = 'No scheduled times yet, can’t be placed on the calendar.'
export const ONLINE_ONLY_TEXT = 'Online only, no set meeting time, so it isn’t placed on the calendar.'
export const placementNote = (c) => (courseTiming(c) === 'tbd' ? UNPLACEABLE_TEXT : c.all_non_meeting ? ONLINE_ONLY_TEXT : null)
