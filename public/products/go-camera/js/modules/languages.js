// Phrases are ordered: photo, start video, stop video, gallery, undo, redo.
export const VOICE_LANGUAGES = [
  { code: "en-US", label: "English", phrases: ["take a photo", "start recording", "stop recording", "open gallery", "undo", "redo"] },
  { code: "es-ES", label: "Español", phrases: ["tomar una foto", "empezar a grabar", "detener la grabación", "abrir galería", "deshacer", "rehacer"] },
  { code: "fr-FR", label: "Français", phrases: ["prendre une photo", "commencer l'enregistrement", "arrêter l'enregistrement", "ouvrir la galerie", "annuler", "rétablir"] },
  { code: "pt-BR", label: "Português", phrases: ["tirar uma foto", "começar a gravar", "parar gravação", "abrir galeria", "desfazer", "refazer"] },
  { code: "de-DE", label: "Deutsch", phrases: ["foto aufnehmen", "aufnahme starten", "aufnahme stoppen", "galerie öffnen", "rückgängig", "wiederholen"] },
  { code: "it-IT", label: "Italiano", phrases: ["scatta una foto", "inizia registrazione", "ferma registrazione", "apri galleria", "annulla", "ripristina"] },
  { code: "nl-NL", label: "Nederlands", phrases: ["maak een foto", "start opname", "stop opname", "open galerij", "ongedaan maken", "opnieuw uitvoeren"] },
  { code: "pl-PL", label: "Polski", phrases: ["zrób zdjęcie", "rozpocznij nagrywanie", "zatrzymaj nagrywanie", "otwórz galerię", "cofnij", "ponów"] },
  { code: "ru-RU", label: "Русский", phrases: ["сделать фото", "начать запись", "остановить запись", "открыть галерею", "отменить", "повторить"] },
  { code: "uk-UA", label: "Українська", phrases: ["зробити фото", "почати запис", "зупинити запис", "відкрити галерею", "скасувати", "повторити"] },
  { code: "ar-SA", label: "العربية", phrases: ["التقط صورة", "ابدأ التسجيل", "أوقف التسجيل", "افتح المعرض", "تراجع", "إعادة"] },
  { code: "hi-IN", label: "हिन्दी", phrases: ["फोटो लें", "रिकॉर्डिंग शुरू करें", "रिकॉर्डिंग बंद करें", "गैलरी खोलें", "पूर्ववत करें", "फिर से करें"] },
  { code: "bn-IN", label: "বাংলা", phrases: ["ছবি তুলুন", "রেকর্ডিং শুরু করুন", "রেকর্ডিং বন্ধ করুন", "গ্যালারি খুলুন", "পূর্বাবস্থায় ফেরান", "আবার করুন"] },
  { code: "ur-PK", label: "اردو", phrases: ["تصویر لیں", "ریکارڈنگ شروع کریں", "ریکارڈنگ بند کریں", "گیلری کھولیں", "واپس کریں", "دوبارہ کریں"] },
  { code: "tr-TR", label: "Türkçe", phrases: ["fotoğraf çek", "kaydı başlat", "kaydı durdur", "galeriyi aç", "geri al", "yinele"] },
  { code: "ja-JP", label: "日本語", phrases: ["写真を撮る", "録画開始", "録画停止", "ギャラリーを開く", "元に戻す", "やり直す"] },
  { code: "ko-KR", label: "한국어", phrases: ["사진 찍기", "녹화 시작", "녹화 중지", "갤러리 열기", "실행 취소", "다시 실행"] },
  { code: "zh-CN", label: "中文", phrases: ["拍照", "开始录像", "停止录像", "打开相册", "撤销", "重做"] },
  { code: "ro-RO", label: "Română", phrases: ["fă o fotografie", "începe înregistrarea", "oprește înregistrarea", "deschide galeria", "anulează", "refă"] },
  { code: "th-TH", label: "ไทย", phrases: ["ถ่ายรูป", "เริ่มบันทึกวิดีโอ", "หยุดบันทึกวิดีโอ", "เปิดแกลเลอรี", "เลิกทำ", "ทำซ้ำ"] },
  { code: "vi-VN", label: "Tiếng Việt", phrases: ["chụp ảnh", "bắt đầu quay", "dừng quay", "mở thư viện", "hoàn tác", "làm lại"] },
  { code: "id-ID", label: "Bahasa Indonesia", phrases: ["ambil foto", "mulai merekam", "hentikan rekaman", "buka galeri", "urungkan", "ulangi"] },
  { code: "ms-MY", label: "Bahasa Melayu", phrases: ["ambil gambar", "mula rakaman", "hentikan rakaman", "buka galeri", "buat asal", "buat semula"] },
  { code: "sv-SE", label: "Svenska", phrases: ["ta ett foto", "starta inspelning", "stoppa inspelning", "öppna galleri", "ångra", "gör om"] },
  { code: "da-DK", label: "Dansk", phrases: ["tag et billede", "start optagelse", "stop optagelse", "åbn galleri", "fortryd", "gentag"] },
  { code: "nb-NO", label: "Norsk", phrases: ["ta et bilde", "start opptak", "stopp opptak", "åpne galleri", "angre", "gjør om"] },
  { code: "fi-FI", label: "Suomi", phrases: ["ota valokuva", "aloita tallennus", "lopeta tallennus", "avaa galleria", "kumoa", "tee uudelleen"] },
  { code: "el-GR", label: "Ελληνικά", phrases: ["βγάλε φωτογραφία", "έναρξη εγγραφής", "διακοπή εγγραφής", "άνοιξε τη συλλογή", "αναίρεση", "επανάληψη"] },
  { code: "he-IL", label: "עברית", phrases: ["צלם תמונה", "התחל הקלטה", "עצור הקלטה", "פתח גלריה", "בטל", "בצע שוב"] },
  { code: "cs-CZ", label: "Čeština", phrases: ["vyfoť", "spustit nahrávání", "zastavit nahrávání", "otevřít galerii", "zpět", "znovu"] }
];

const ACTIONS = ["takePhoto", "startRecording", "stopRecording", "openGallery", "undo", "redo"];

function normalize(text) {
  return String(text).normalize("NFKC").toLocaleLowerCase()
    .replace(/[\p{P}\p{S}]/gu, " ").replace(/\s+/g, " ").trim();
}

export function localizedCommands(language, scope) {
  const entry = VOICE_LANGUAGES.find(item => item.code === language);
  if (!entry || entry.code === "en-US") return [];
  const indices = scope === "camera" ? [0, 1, 2, 3] : [3, 4, 5];
  return indices.map(index => ({
    id: `localized-${index}`,
    action: scope === "studio" && index === 3 ? "openStudioGallery" : ACTIONS[index],
    phrases: [entry.phrases[index]],
    module: entry.label
  }));
}

export function matchLocalizedCommand(transcript, language, scope) {
  const spoken = normalize(transcript);
  return localizedCommands(language, scope).find(command => normalize(command.phrases[0]) === spoken) || null;
}

export function populateLanguageSelect(select, selected) {
  for (const language of VOICE_LANGUAGES) {
    const option = document.createElement("option");
    option.value = language.code;
    option.textContent = language.label;
    select.append(option);
  }
  select.value = VOICE_LANGUAGES.some(language => language.code === selected) ? selected : "en-US";
}
