import { formatBatchReviewText, generateReviewCardPng } from './reviewCard.js';

export async function sendTelegramBatchReview(
  review,
  {
    botToken = process.env.BOT_TOKEN,
    chatId = process.env.CHAT_ID,
    fetchImpl = globalThis.fetch,
  } = {}
) {
  const pngBuffer = generateReviewCardPng(review);
  const caption = formatBatchReviewText(review);

  const cleanToken = String(botToken || '').trim();
  const cleanChatId = String(chatId || '').trim();

  if (
    !cleanToken ||
    !cleanChatId ||
    cleanToken === 'your_telegram_bot_token_here' ||
    cleanChatId === 'your_telegram_chat_id_here'
  ) {
    return {
      ok: false,
      sent: false,
      error: 'BOT_TOKEN and CHAT_ID must be configured in backend/.env',
      cardBytes: pngBuffer.length,
      caption,
      textBody: caption,
    };
  }

  const baseApi = `https://api.telegram.org/bot${cleanToken}`;
  const form = new FormData();
  form.append('chat_id', cleanChatId);
  form.append('caption', caption);
  form.append(
    'photo',
    new Blob([pngBuffer], { type: 'image/png' }),
    'grainguard-review.png'
  );

  const photoRes = await fetchImpl(`${baseApi}/sendPhoto`, {
    method: 'POST',
    body: form,
  });
  const photoJson = await photoRes.json();
  if (!photoRes.ok || !photoJson?.ok) {
    throw new Error(
      `Telegram /sendPhoto failed: ${photoJson?.description || photoRes.status}`
    );
  }

  return {
    ok: true,
    sent: true,
    cardBytes: pngBuffer.length,
    caption,
    textBody: caption,
    photoMessageId: photoJson.result?.message_id ?? null,
  };
}
