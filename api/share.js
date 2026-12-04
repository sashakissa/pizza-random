/* Готує повідомлення «Колесо вирішило…» з кнопкою, яке користувач
   надсилає в будь-який чат через Telegram.WebApp.shareMessage().
   Потрібні змінні оточення у Vercel:
     BOT_TOKEN       — токен від @BotFather (обовʼязково)
     APP_SHORT_NAME  — short name мініапки з /newapp (за замовчуванням "spin") */
const crypto = require("crypto");

function checkInitData(initData, token) {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(token).digest();
  const calc = crypto.createHmac("sha256", secret).update(dataCheck).digest("hex");
  if (calc.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash))) return null;
  const age = Date.now() / 1000 - Number(params.get("auth_date") || 0);
  if (age > 24 * 3600) return null;
  try { return JSON.parse(params.get("user") || "null"); } catch (e) { return null; }
}

async function tgApi(token, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
}

let botUsername = null;

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const token = process.env.BOT_TOKEN;
  if (!token) return res.status(500).json({ error: "BOT_TOKEN is not set" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const user = checkInitData(String(body.initData || ""), token);
  if (!user || !user.id) return res.status(401).json({ error: "bad initData" });

  const text = String(body.text || "").trim().slice(0, 300) || "Колесо вирішило.";
  try {
    if (!botUsername) botUsername = (await tgApi(token, "getMe")).username;
    const appLink = `https://t.me/${botUsername}/${process.env.APP_SHORT_NAME || "spin"}`;
    const prepared = await tgApi(token, "savePreparedInlineMessage", {
      user_id: user.id,
      result: {
        type: "article",
        id: crypto.randomBytes(8).toString("hex"),
        title: "🍕 " + text.slice(0, 60),
        input_message_content: { message_text: "🍕 " + text },
        reply_markup: { inline_keyboard: [[{ text: "Крутнути колесо 🎡", url: appLink }]] },
      },
      allow_user_chats: true,
      allow_group_chats: true,
      allow_channel_chats: true,
    });
    return res.status(200).json({ id: prepared.id });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
};
