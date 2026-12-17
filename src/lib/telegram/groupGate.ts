import { normalizeQuery } from './slug.ts'

export const isGroupChatType = (type: string | undefined): boolean =>
  type === 'group' || type === 'supergroup'

interface ProtectedMessageLike {
  is_automatic_forward?: boolean
  sender_chat?: { id?: number } | unknown
}

/**
 * Channel-origin posts (linked-channel auto-forwards, posts sent as a channel
 * or linked channel identity, Telegram's 777000 service account) and messages
 * from other bots must never be searched or auto-deleted.
 *
 * Exception: anonymous group admins post with `sender_chat` = the group itself
 * and `from` = GroupAnonymousBot. Those are real owner/admin requests.
 */
export const isProtectedGroupMessage = (
  message: ProtectedMessageLike,
  from?: { id?: number; is_bot?: boolean } | null,
  chatId?: number | string
): boolean => {
  const senderChatId = (message.sender_chat as { id?: number } | undefined)?.id
  const isAnonymousAdmin =
    typeof senderChatId === 'number' &&
    chatId !== undefined &&
    String(senderChatId) === String(chatId)
  if (isAnonymousAdmin) return false

  return Boolean(
    message.is_automatic_forward ||
      message.sender_chat ||
      from?.is_bot ||
      from?.id === 777000
  )
}

const CASUAL_PHRASES = new Set([
  'hi', 'hii', 'hiii', 'hello', 'helo', 'hey', 'heyy', 'yo', 'sup', 'wassup', 'gm', 'gn',
  'good morning', 'good night', 'good evening', 'good afternoon', 'good day',
  'namaste', 'namaskar', 'salam', 'assalamualaikum', 'assalamu alaikum',
  'hello everyone', 'hi everyone', 'hi all', 'hello all', 'hi guys', 'hello guys',
  'hey guys', 'hi team', 'hello team', 'dear friends', 'hello friends',
  'thanks', 'thank you', 'thanku', 'thank u', 'thx', 'ty', 'welcome', 'you are welcome',
  'most welcome', 'bye', 'goodbye', 'good bye', 'see you', 'see ya', 'take care',
  'ok', 'okay', 'ok thanks', 'ok thank you', 'cool', 'nice', 'great', 'awesome',
  'amazing', 'wow', 'lol', 'lmao', 'haha', 'hahaha', 'hehe', 'hmm', 'hmmm',
  'yes', 'no', 'yep', 'nope', 'yeah', 'yeah sure', 'sure', 'done', 'fine', 'good',
  'bro', 'bhai', 'bruh', 'guys', 'dost', 'dosto',
  'kaise ho', 'kaise ho sab', 'kya haal hai', 'kya haal', 'sab badhiya', 'badhiya',
  'sab theek', 'theek hai', 'thik hai', 'how are you', 'how are you doing',
  'how is everyone', 'whats up', 'what is up', 'whats going on',
  'congrats', 'congratulations', 'good job', 'well done',
])

const FILLER_WORDS = new Set([
  'hi', 'hii', 'hiii', 'hello', 'helo', 'hey', 'heyy', 'yo', 'sup', 'wassup', 'gm', 'gn',
  'good', 'morning', 'night', 'evening', 'afternoon', 'day', 'everyone', 'all', 'guys',
  'guy', 'bro', 'bhai', 'bruh', 'dost', 'dosto', 'dear', 'friends', 'friend', 'team',
  'thanks', 'thank', 'thanku', 'u', 'you', 'thx', 'ty', 'welcome', 'bye', 'goodbye', 'ok',
  'okay', 'k', 'cool', 'nice', 'great', 'awesome', 'amazing', 'wow', 'lol', 'lmao',
  'haha', 'hahaha', 'hehe', 'hmm', 'hmmm', 'yes', 'yep', 'yeah', 'sure', 'done', 'fine',
  'no', 'nope', 'haan', 'han', 'nahi', 'nhi', 'kaise', 'ho', 'kya', 'haal', 'hai', 'sab',
  'badhiya', 'theek', 'thik', 'how', 'are', 'is', 'whats', 'what', 'up', 'going', 'on',
  'namaste', 'namaskar', 'salam', 'assalamualaikum', 'assalamu', 'alaikum', 'congrats',
  'congratulations', 'job', 'well', 'see', 'ya', 'take', 'care', 'most',
])

const PROMO_PATTERNS: RegExp[] = [
  /https?:\/\//i,
  /\bt\.me\//i,
  /\bwww\./i,
  /@[a-z0-9_]{4,}/i,
  /\bjoin\b.{0,24}\b(channel|group|telegram)\b/i,
  /\bjoin (now|fast|quick|today|us)\b/i,
  /\b(dm|inbox|message|contact|text) me\b/i,
  /\b(link in bio|click here|check bio|check my profile)\b/i,
  /\bearn\b.{0,20}\b(money|cash|daily|weekly|monthly|rupees|dollars|inr|usd)\b/i,
  /\b(work from home|part time job|online job)\b/i,
  /\b(free|buy|sell|selling|purchase)\b.{0,24}\b(followers|subscribers|views|likes|members|accounts?)\b/i,
  /\b(promo|promotion|paid|sponsor|sponsored)\b.{0,24}\b(code|offer|link|post|dm|me|here|available|contact)\b/i,
  /\b(crypto|trading|forex|binary)\b.{0,24}\b(signals?|tips?|course|profits?|earn|investment|platform|app)\b/i,
  /\b(loan|credit)\b.{0,24}\b(offer|available|approved|instant|apply|low interest)\b/i,
  /\b(apply now|register now|registration link|refer and earn|referral bonus)\b/i,
  /\b(guaranteed returns?|investment plan|double your)\b/i,
  /(?:\+?\d[\s-]?){10,}/,
]

export const isPromoGroupText = (text: string): boolean =>
  PROMO_PATTERNS.some((pattern) => pattern.test(text))

export const isCasualGroupText = (text: string): boolean => {
  const normalized = normalizeQuery(text)
  if (!normalized) return true
  if (CASUAL_PHRASES.has(normalized)) return true
  const words = normalized.split(' ')
  return words.length <= 4 && words.every((word) => FILLER_WORDS.has(word))
}

/**
 * Group messages are treated as title searches only when they look like one.
 * Greetings, small talk, promo spam, links and long chatter are ignored so
 * moderation bots / humans can deal with them.
 */
export const shouldSkipGroupText = (text: string): boolean => {
  const normalized = normalizeQuery(text)
  if (!normalized || normalized.length < 2) return true
  if (normalized.split(' ').length > 10) return true
  if (isCasualGroupText(text)) return true
  if (isPromoGroupText(text)) return true
  return false
}
