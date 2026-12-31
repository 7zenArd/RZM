// Remove network identifiers and stream tokens from logs before the user shares them.
export function scrubLog(text: string): string {
  return text
    .replace(/(https?:\/\/[^\s?]*googlevideo\.com[^\s?]*)\?\S*/g, '$1?…')
    .replace(/([?&](?:ip|ipbits|sig|signature|lsig|key|token|pot)=)[^&\s]*/gi, '$1•')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '•.•.•.•')
    .replace(/\b(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}\b/gi, '•:•:•');
}
