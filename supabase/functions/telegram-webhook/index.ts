// @ts-nocheck
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { configureTelegramWebhook, isVerifiedTelegramRequest, webhookConfigIsValid } from './security.js';

const escapeHtml = (value) => String(value ?? '').replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

// A cold start can register the same URL again without dropping pending updates.
let configuredWebhook;
function ensureWebhook(secret, token, supabaseUrl) {
  if (!configuredWebhook) {
    configuredWebhook = configureTelegramWebhook({ secret, token, supabaseUrl })
      .catch(() => { configuredWebhook = undefined; throw new Error('Webhook unavailable'); });
  }
  return configuredWebhook;
}

serve(async (req) => {
  const secret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const url = Deno.env.get('SUPABASE_URL');
  if (!webhookConfigIsValid(secret, token, url)) {
    return new Response('Webhook unavailable', { status: 503 });
  }
  try {
    await ensureWebhook(secret, token, url);
  } catch {
    return new Response('Webhook unavailable', { status: 503 });
  }
  if (!isVerifiedTelegramRequest(req, secret)) {
    return new Response('Unauthorized', { status: 401 });
  }
  try {
    const update = await req.json() as any;

    if (update.message && update.message.text) {
      const chatId = update.message.chat.id;
      const text = update.message.text;
      const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SERVICE_ROLE_KEY") ?? "");

      const sendMessage = async (pesan: string) => {
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: pesan, parse_mode: "HTML", disable_web_page_preview: true })
        });
      };

      // A link token can only be consumed from a private conversation with
      // the actual Telegram sender. Never publish it back into a class group.
      if (/^\/link(?:@[\w_]+)?(?:\s|$)/i.test(text)) {
        if (update.message.chat.type !== 'private') return new Response('OK', { status: 200 });
        const code = /^\/link(?:@[\w_]+)?\s+([0-9a-f]{48})$/i.exec(text)?.[1]?.toLowerCase();
        if (!code || !Number.isSafeInteger(update.message.from?.id)) {
          await sendMessage('Kode tidak valid. Salin perintah /link dan kode dari ClassHub.');
          return new Response('OK', { status: 200 });
        }
        const { data, error } = await supabase.rpc('confirm_telegram_link_code', {
          p_code: code,
          p_chat_id: chatId,
          p_telegram_user_id: update.message.from.id
        });
        await sendMessage(!error && data
          ? 'Akun Telegram berhasil ditautkan. Kode pemulihan password akan dikirim lewat chat pribadi ini.'
          : 'Kode tidak berlaku, sudah kedaluwarsa, atau akun sudah tertaut. Buat kode baru di ClassHub.');
        return new Response('OK', { status: 200 });
      }

      // 1. ROUTING: /start
      if (text.startsWith("/start")) {
        const welcomeText = 
          "🤖 <b>Halo! Saya Bot ClassHub.</b>\n\n" +
          "<b>📌 Menu:</b>\n" +
          "/jadwal - Jadwal tetap mingguan\n" +
          "/tugas - Daftar tugas\n" +
          "/pengumuman - Pengumuman terbaru\n" +
          "/pengganti - Jadwal kelas pengganti\n" +
          "/spin - Spin Wheel";
        await sendMessage(welcomeText);
      }

      // 2. ROUTING: /tugas (Tabel: assignments)
      else if (text.startsWith("/tugas")) {
        const { data: tugasData } = await supabase.from("assignments").select("title, deadline, courses(name)").order("deadline", { ascending: true }).limit(5);
        let balasan = "📝 <b>Daftar Tugas Aktif:</b>\n\n";
        balasan += tugasData?.length ? tugasData.map((i, idx) => `${idx + 1}. <b>${escapeHtml(i.title)}</b> (${escapeHtml(i.courses?.name)})\n📅 Deadline: ${new Date(i.deadline).toLocaleDateString('id-ID', { dateStyle: 'full' })}`).join("\n\n") : "Tidak ada tugas aktif.";
        await sendMessage(balasan);
      }

      // 3. ROUTING: /jadwal (Tabel: weekly_schedules)
      else if (text.startsWith("/jadwal")) {
        const dayEng = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Jakarta' }).format(new Date()).toLowerCase();
        const { data: rutin } = await supabase.from("weekly_schedules").select("*, courses(name), start_slot:time_slots!weekly_schedules_start_slot_id_fkey(start_time), end_slot:time_slots!weekly_schedules_end_slot_id_fkey(end_time)").eq("day_of_week", dayEng).eq("is_active", true);
        
        let balasan = "📚 <b>Jadwal Kuliah Hari Ini:</b>\n\n";
        balasan += rutin?.length ? rutin.map(i => `<b>[${escapeHtml(i.courses?.name)}]</b> [${escapeHtml(i.start_slot?.start_time?.slice(0,5))}-${escapeHtml(i.end_slot?.end_time?.slice(0,5))}]`).join("\n") : "Tidak ada jadwal rutin hari ini.";
        await sendMessage(balasan);
      }

      // 4. ROUTING: /pengganti (Tabel: calendar_events)
      else if (text.startsWith("/pengganti")) {
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
        const datePart = (type) => parts.find((part) => part.type === type)?.value;
        const todayISO = `${datePart('year')}-${datePart('month')}-${datePart('day')}`;
        const { data: pengganti } = await supabase.from("calendar_events").select("notes, courses(name)").eq("event_date", todayISO);
        
        let balasan = "🗓 <b>Jadwal Kelas Pengganti Hari Ini:</b>\n\n";
        balasan += pengganti?.length ? pengganti.map(i => `• <b>${escapeHtml(i.courses?.name)}:</b> ${escapeHtml(i.notes)}`).join("\n") : "Tidak ada jadwal kelas pengganti.";
        await sendMessage(balasan);
      }

      // 5. ROUTING: /pengumuman (Tabel: announcements)
      else if (text.startsWith("/pengumuman")) {
        const { data: info, error } = await supabase
          .from("announcements")
          .select("content, profiles(nickname, full_name)")
          .order("is_pinned", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(3);
        
        let balasan = "🛠 <b>Cek Pengumuman v2:</b>\n\n";
        
        if (error) {
          balasan += '⚠️ Data pengumuman belum bisa dimuat.';
        } else if (info && info.length > 0) {
           balasan += info.map(i => {
             const authorName = i.profiles?.nickname || i.profiles?.full_name || "Anggota";
             const safeContent = i.content.length > 300 ? i.content.slice(0, 300) + '...' : i.content;
             return `🗣 <b>${escapeHtml(authorName)}</b>\n${escapeHtml(safeContent)}`;
           }).join("\n\n---\n\n");
        } else {
           balasan += 'Tidak ada pengumuman terbaru.';
        }
        
        await sendMessage(balasan);
      }
      
      // 6. ROUTING: /spin
      else if (text.startsWith("/spin")) {
        const kandidat = ["Aishwa", "Faishal", "Nala", "Obed", "Rifa", "Sulthan", "Diro", "Devon", "Alba", "Yasser", "Nelson", "Dota", "Garra", "Radit", "Divo", "Intan", "Igan"];
        await sendMessage(`🎡 <b>Spin Wheel:</b> Terpilih: <b>${kandidat[Math.floor(Math.random() * kandidat.length)]}</b>!`);
      }
    }
    return new Response("OK", { status: 200 });
  } catch (err) {
    return new Response("OK", { status: 200 });
  }
});
