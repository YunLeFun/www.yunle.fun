/** Email validation helper shared by transactional email senders. */

'use strict'

function looksLikeEmail(value) {
  if (typeof value !== 'string' || /\s/.test(value))
    return false
  const at = value.indexOf('@')
  const dot = value.lastIndexOf('.')
  return at > 0 && at === value.lastIndexOf('@') && dot > at + 1 && dot < value.length - 1
}

module.exports = { looksLikeEmail }
