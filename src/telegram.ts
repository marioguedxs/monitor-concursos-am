export interface SendTelegramOptions {
  dryRun: boolean;
}

/**
 * Envia uma mensagem HTML para o Telegram ou imprime no console em modo dry-run.
 */
export async function sendTelegram(
  message: string,
  options: SendTelegramOptions,
): Promise<boolean> {
  if (options.dryRun) {
    console.log("[DRY-RUN] Mensagem que seria enviada ao Telegram:\n" + message + "\n---");
    return true;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    throw new Error(
      "Variáveis TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID são obrigatórias fora do modo --dry-run / --init.",
    );
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: "HTML",
        disable_web_page_preview: false,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      const errorBody = await res.text();
      console.error(`Erro Telegram (${res.status}): ${errorBody}`);
      return false;
    }

    return true;
  } catch (err) {
    console.error("Falha de rede ao enviar mensagem no Telegram:", err);
    return false;
  }
}
