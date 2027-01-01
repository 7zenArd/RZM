// Recognize both the current diagnostic and errors retained from older builds.
export function isMissingPlaybackClient(message: string): boolean {
  return message.includes('No client could obtain a playback link') || message.includes('Không client nào');
}
