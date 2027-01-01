// Legacy diagnostics were stored in Vietnamese. Translate only known complete
// message shapes for display/export; leave unknown messages and captured data
// unchanged so track names, error details and historical evidence stay intact.
const legacy: [RegExp, string][] = [
  [/^tải bài: ([\s\S]*)$/, 'Loading track: $1'],
  [/^chuẩn bị trình phát lần đầu \(phân tích player YouTube trên máy\)$/, 'Preparing player for the first time (analyzing the YouTube player locally)'],
  [/^có link sau (\d+)ms \(bài đã tải\)$/, 'Link ready after $1ms (downloaded track)'],
  [/^có link sau (\d+)ms$/, 'Link ready after $1ms'],
  [/^bấm Bài sau → về lại bài vừa rời$/, 'Next → returning to the previous track'],
  [/^bấm Bài sau$/, 'Next pressed'],
  [/^bấm Bài trước$/, 'Previous pressed'],
  [/^Bài trước → bài vừa nghe$/, 'Previous → recently played track'],
  [/^Bài trước → bài phía trên trong hàng đợi \(chưa có lịch sử\)$/, 'Previous → preceding queued track (no history)'],
  [/^người dùng bấm phát \/ dừng trong app$/, 'User pressed play / pause in the app'],
  [/^chưa xếp bài sau \((.*?)\): lỗi lấy link \((.*)\)$/, 'Could not queue next track ($1): link error ($2)'],
  [/^chưa xếp bài sau \((.*?)\): đã đổi bài$/, 'Could not queue next track ($1): track changed'],
  [/^chưa xếp bài sau \((.*?)\): bài hiện tại còn đang nạp$/, 'Could not queue next track ($1): current track is still loading'],
  [/^tự tua \(nghe tiếp \/ tải lại link\) ([\s\S]*)$/, 'Auto-seek (resume / link refresh) $1'],
  [/^tự tua \(phát lại bị về đầu bài\) ([\s\S]*)$/, 'Auto-seek (playback restarted at beginning) $1'],
  [/^nghe dở ở (.*?)s \(gần hết bài\) → phát lại từ đầu$/, 'Resume position $1s (near the end) → restart'],
  [/^báo hết sai \(ở (.*?)\) → bỏ qua$/, 'Incorrect end-of-track event (at $1) → ignored'],
  [/^hết bài \(báo hết\) → bài kế$/, 'Track ended (end event) → next track'],
  [/^hết bài \(tự tính\) → bài kế$/, 'Track ended (estimated) → next track'],
  [/^trình phát tự sang bài khác$/, 'Player advanced to the next track'],
  [/^trạng thái trình phát thuộc bài khác \((.*?)\) → tải lại từ đầu, không tua$/, 'Player state belongs to another track ($1) → reloading from the beginning without seeking'],
  [/^không trượt tốc độ được → crossfade$/, 'Speed transition unavailable → using crossfade'],
  [/^crossfade lỗi: ([\s\S]*)$/, 'Crossfade error: $1'],
  [/^chế độ → ([\s\S]*)$/, 'Audio mode → $1'],
  [/^equalizer bật \((.*)\)$/, 'Equalizer on ($1)'],
  [/^equalizer tắt$/, 'Equalizer off'],
  [/^stream lỗi: ([\s\S]*)$/, 'Stream error: $1'],
  [/^mở bài (.*?) bằng stream$/, 'Opening track $1 using stream'],
  [/^mở bài (.*?) bằng buffer$/, 'Opening track $1 using buffer'],
  [/^không dựng được bài (.*?): ([\s\S]*)$/, 'Could not prepare track $1: $2'],
  [/^nguồn hiệu ứng không chạy được \(2 lần liền đứng im ở đầu\) → tạm nghe tiếng thường cho bài này$/, 'Effects source stalled twice at the start → using normal audio for this track'],
  [/^mở lại nguồn quá nhiều lần → tạm nghe tiếng thường cho bài này$/, 'Effects source restarted too many times → using normal audio for this track'],
  [/^resume lỗi: ([\s\S]*)$/, 'Resume error: $1'],
  [/^ctx không chạy: ([\s\S]*)$/, 'Audio context not running: $1'],
  [/^→ trả tiếng về trình phát chính \(ctx không chạy\)$/, '→ Returning audio to the main player (audio context not running)'],
  [/^nguồn đang ở (.*?)x, cần (.*?)x → crossfade$/, 'Effects source is at $1x, expected $2x → crossfade'],
  [/^nguồn đã hết file \(pos=(.*?)\) mà nhạc ở (.*?)s → mở lại nguồn$/, 'Effects source reached the end (pos=$1) while playback is at $2s → reopening source'],
  [/^nhạc vừa nhảy tới (.*?)s \(nghe tiếp chỗ cũ \/ tua\) → nguồn hiệu ứng theo$/, 'Playback jumped to $1s (resume / seek) → syncing effects source'],
  [/^nguồn chạy chậm hơn nhạc (.*?)s \(máy bận \/ thiếu dữ liệu\)$/, 'Effects source is $1s behind playback (device busy / buffering)'],
  [/^tua lại: lệch (.*?)s$/, 'Resyncing: drift $1s'],
  [/^nguồn đứng im ở (.*?)s → mở lại nguồn$/, 'Effects source stalled at $1s → reopening source'],
  [/^→ chuyển sang bộ hiệu ứng$/, '→ Switching to audio effects'],
  [/^thông báo: ([\s\S]*)$/, 'Notification: $1'],
  [/^luồng JS khựng (\d+)ms(.*)$/, 'JS thread stalled for $1ms$2'],
  [/^giao diện khựng (\d+)ms(.*)$/, 'UI stalled for $1ms$2'],
  [/^đang ở: ([\s\S]*)$/, 'Current screen: $1'],
  [/^dựng sẵn tab: xong, đóng băng lại$/, 'Tab preloading complete; hidden tabs frozen'],
  [/^dựng sẵn tab: (.*)$/, 'Preloading tab: $1'],
  [/^bấm Home lần nữa: cuộn về đầu$/, 'Home pressed again: scroll to top'],
  [/^bật bàn phím trang Tìm kiếm: (.*)$/, 'Open Search keyboard: $1'],
  [/^import: bàn phím hiện$/, 'Import: keyboard shown'],
  [/^import: bàn phím ẩn$/, 'Import: keyboard hidden'],
  [/^thả mini player vào dock$/, 'Mini player dropped into dock'],
  [/^cảnh báo: iOS báo app sắp hết bộ nhớ \(RAM\)$/, 'Warning: iOS reported low memory'],
  [/^cảnh báo \(vô hại\): ([\s\S]*)$/, 'Warning (harmless): $1'],
  [/^cảnh báo: ([\s\S]*)$/, 'Warning: $1'],
  [/^LỖI NẶNG \(app tắt\): ([\s\S]*)$/, 'FATAL ERROR (app closed): $1'],
  [/^lỗi: ([\s\S]*)$/, 'Error: $1'],
  [/^phiên trước kết thúc khi đang phát nhạc ở nền \((\d+) phút sau lần ghi cuối\)$/, 'Previous session ended while playing in the background ($1 minutes after the last log entry)'],
  [/^xoá bản tải: (\d+) bài$/, 'Deleted downloads: $1 tracks'],
  [/^lời Zing: không tìm thấy "(.*)" \((\d+) kết quả\)$/, 'Zing lyrics: no match for "$1" ($2 results)'],
  [/^lời Zing: có lời chạy theo câu \((\d+) câu\) cho "(.*)"$/, 'Zing lyrics: synced lyrics ($1 lines) for "$2"'],
  [/^lời Zing: bài "(.*)" không có lời$/, 'Zing lyrics: track "$1" has no lyrics'],
  [/^lời Zing lỗi: ([\s\S]*)$/, 'Zing lyrics error: $1'],
  [/^sao lưu thư viện lỗi: ([\s\S]*)$/, 'Library backup error: $1'],
  [/^khôi phục thư viện lỗi: ([\s\S]*)$/, 'Library restore error: $1'],
  [/^khôi phục thư viện: chưa có bản sao nào trên tài khoản$/, 'Library restore: no backup found for account'],
  [/^mất mạng → chế độ offline \(chỉ phát bài đã tải\)$/, 'Connection lost → offline mode (downloaded tracks only)'],
  [/^có mạng lại$/, 'Connection restored'],
  [/^đĩa than: mở băng \(app lên lại\)$/, 'Vinyl: resumed visuals (app foreground)'],
  [/^đĩa than: đóng băng khi xuống nền$/, 'Vinyl: paused visuals in background'],
  [/^đĩa: đáng lẽ đang quay mà đứng yên → cho quay lại$/, 'Vinyl: record stopped unexpectedly → restarting rotation'],
  [/^thanh thời gian đĩa than: tua tới (.*)$/, 'Vinyl seek bar: seek to $1'],
  [/^thanh thời gian đĩa than: bắt đầu kéo$/, 'Vinyl seek bar: drag started'],
  [/^thanh thời gian đĩa than: chạm ở (.*)$/, 'Vinyl seek bar: touched at $1'],
  [/^thanh thời gian đĩa than: cử chỉ tua bị huỷ hoặc tay rời khỏi cung \(không tua\)$/, 'Vinyl seek bar: gesture cancelled or left the arc (no seek)'],
  [/^— mở app (.*?) —$/, '— App opened $1 —'],
  [/^— mở app (.*?) — lần trước còn chạy tới (.*)$/, '— App opened $1 — previous session was active until $2'],
];

export function formatLogMessage(message: string): string {
  const playerState = /^trình phát: (.*?) → (.*?) ở (.*?) \((.*)\)$/.exec(message);
  if (playerState) {
    const state = (value: string) => value.replace('chưa tải', 'not loaded').replace('chờ tải', 'buffering').replace('phát', 'playing').replace('dừng', 'paused');
    return `Player: ${state(playerState[1])} → ${state(playerState[2])} at ${playerState[3]} (${playerState[4]})`;
  }
  for (const [pattern, replacement] of legacy) {
    if (pattern.test(message)) return message.replace(pattern, replacement);
  }
  return message;
}

// Both formats must remain readable across an app update: previous-session
// detection uses these markers before new logs have been written.
export const isSessionStart = (message: string): boolean => message.startsWith('— mở app') || message.startsWith('— App opened');
export const isBackgroundSummary = (message: string): boolean => message.startsWith('nền 20s') || message.startsWith('Background 20s');
export const backgroundMusicEvents = (message: string): number => Number(/(?:trạng thái nhạc|music status) (\d+)/.exec(message)?.[1] ?? 0);
