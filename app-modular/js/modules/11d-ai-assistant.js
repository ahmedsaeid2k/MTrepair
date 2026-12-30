/* ============================================================
   Google Gemini AI Integration Engine (محرك الذكاء الاصطناعي)
   ============================================================ */

function renderAiMarkdownToHtml(md){
  if(!md) return '';
  let s = escapeHtml(String(md).trim());

  // Bold: **text**
  s = s.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');

  // Italic: *text*
  s = s.replace(/\*(.*?)\*/g, '<i>$1</i>');

  // Code / Badges: `text`
  s = s.replace(/`([^`]+)`/g, '<code class="mono" style="background:rgba(124,58,237,0.08);color:#6d28d9;padding:1px 5px;border-radius:4px;font-size:12px;font-weight:600;">$1</code>');

  // Headings
  s = s.replace(/^###\s*(.*?)$/gm, '<h4 style="margin:14px 0 6px 0;font-size:13.5px;color:var(--ink);font-weight:800;display:flex;align-items:center;gap:6px;"><span style="color:#7c3aed;">▸</span> $1</h4>');
  s = s.replace(/^##\s*(.*?)$/gm, '<h3 style="margin:16px 0 8px 0;font-size:15px;color:var(--primary);font-weight:800;border-bottom:1px dashed var(--line);padding-bottom:4px;">$1</h3>');
  s = s.replace(/^#\s*(.*?)$/gm, '<h2 style="margin:18px 0 10px 0;font-size:16px;color:var(--ink);font-weight:900;">$1</h2>');

  // List bullets: * or - or •
  s = s.replace(/^[\*\-•]\s*(.*?)$/gm, '<div style="display:flex;gap:6px;align-items:flex-start;margin:3px 0;padding-right:4px;"><span style="color:#7c3aed;font-size:13px;line-height:1.5;">•</span><div style="flex:1;line-height:1.5;">$1</div></div>');

  // Numbered items: 1. text
  s = s.replace(/^(\d+)\.\s*(.*?)$/gm, '<div style="display:flex;gap:6px;align-items:flex-start;margin:4px 0;padding-right:4px;"><span class="mono font-bold" style="color:#7c3aed;font-size:12px;min-width:18px;line-height:1.6;">$1.</span><div style="flex:1;line-height:1.5;">$2</div></div>');

  // Paragraphs & newlines
  s = s.replace(/\n\n+/g, '<div style="height:10px;"></div>');
  s = s.replace(/\n/g, '<br>');

  return s;
}

async function callGeminiAI(options = {}){
  const cfg = getGeminiSettings();
  if(cfg.enabled === false && !options.ignoreEnabledFlag){
    const err = new Error('ميزة الذكاء الاصطناعي معطّلة حالياً من الإعدادات.');
    err.code = 'AI_DISABLED';
    throw err;
  }

  const model = options.model || cfg.model || 'gemini-2.5-flash';
  const temperature = options.temperature != null ? options.temperature : (cfg.temperature ?? 0.7);
  const maxTokens = options.maxTokens || 2048;
  const systemPrompt = options.systemPrompt || cfg.systemInstruction || DEFAULT_GEMINI_SETTINGS.systemInstruction;
  const timeoutMs = Number(options.timeoutMs) || 25000;

  let contents = [];
  if(Array.isArray(options.contents) && options.contents.length > 0){
    contents = options.contents;
  } else if(options.prompt){
    const parts = [{ text: options.prompt }];
    if(options.inlineImage && typeof options.inlineImage === 'string'){
      const m = options.inlineImage.match(/^data:([^;]+);base64,(.+)$/);
      if(m){
        parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
      }
    }
    contents = [{ role: 'user', parts }];
  } else {
    throw new Error('لم يتم تحديد نص للطلب (prompt is missing)');
  }

  const requestBody = {
    contents: contents,
    generationConfig: {
      temperature: temperature,
      maxOutputTokens: maxTokens
    }
  };
  if(options.responseMimeType){
    requestBody.generationConfig.responseMimeType = options.responseMimeType;
  }

  if(systemPrompt){
    requestBody.systemInstruction = {
      parts: [{ text: systemPrompt }]
    };
  }

  const apiKey = (options.apiKey || cfg.apiKey || '').trim();
  const useBackendProxy = !options.apiKey && (cfg.useBackendProxy === true || !apiKey) && typeof apiPostDirect === 'function';

  let data = {};
  if(useBackendProxy && !apiKey){
    // Prefer backend proxy (key stored securely in GAS PropertiesService, never sent from client)
    try {
      const proxyRes = await apiPostDirect('proxyGeminiRequest', { model, requestBody }, timeoutMs);
      if(proxyRes && proxyRes.ok && proxyRes.data){
        data = proxyRes.data;
      } else if(proxyRes && proxyRes.error){
        throw new Error(proxyRes.error);
      } else {
        const err = new Error('لم يتم إدخال مفتاح Google Gemini API بعد. يرجى ضبط المفتاح في قسم الإعدادات > الذكاء الاصطناعي.');
        err.code = 'NO_API_KEY';
        throw err;
      }
    } catch(proxyErr){
      if(proxyErr && proxyErr.code === 'NO_API_KEY') throw proxyErr;
      const err = new Error('لم يتم إدخال مفتاح Google Gemini API أو تعذر الاتصال بالخادم الوسيط.');
      err.code = 'NO_API_KEY';
      throw err;
    }
  } else {
    if(!apiKey){
      const err = new Error('لم يتم إدخال مفتاح Google Gemini API بعد. يرجى ضبط المفتاح في قسم الإعدادات > الذكاء الاصطناعي.');
      err.code = 'NO_API_KEY';
      throw err;
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(requestBody),
        signal: controller ? controller.signal : undefined
      });
    } catch(netErr){
      if(netErr && netErr.name === 'AbortError'){
        throw new Error('انتهت مهلة الاتصال بخوادم Google Gemini (Timeout). يرجى المحاولة مرة أخرى.');
      }
      throw new Error('تعذر الاتصال بخوادم Google Gemini. يرجى التحقق من اتصال الإنترنت.');
    } finally {
      if(timer) clearTimeout(timer);
    }

    data = await response.json().catch(() => ({}));

    if(!response.ok){
      const apiError = data.error || {};
      const errMsg = apiError.message || 'خطأ غير معروف أثناء استدعاء الذكاء الاصطناعي';
      const status = apiError.status || '';

      if(errMsg.toLowerCase().includes('api key') || errMsg.includes('API_KEY_INVALID') || (status === 'INVALID_ARGUMENT' && errMsg.includes('API_KEY'))){
        throw new Error('مفتاح Google Gemini API غير صالح. يرجى التأكد من نسخه بشكل صحيح من Google AI Studio.');
      }
      if(status === 'RESOURCE_EXHAUSTED' || response.status === 429){
        throw new Error('تم تجاوز حد الاستخدام المسموح لنموذج Gemini مؤقتاً (Rate Limit). يرجى المحاولة بعد قليل.');
      }
      if(response.status === 503 || errMsg.includes('high demand') || errMsg.includes('overloaded')){
        throw new Error('خوادم Google تواجه ضغطاً مؤقتاً حالياً (503). يرجى المحاولة بعد قليل أو تجربة نموذج gemini-2.5-flash-lite.');
      }
      if(response.status === 404 || errMsg.includes('models/')){
        throw new Error(`النموذج (${model}) غير متاح لحسابك. يرجى اختيار gemini-2.5-flash من الإعدادات.`);
      }
      throw new Error(`خطأ Gemini (${response.status}): ${errMsg}`);
    }
  }

  const candidate = data.candidates && data.candidates[0];
  if(!candidate || !candidate.content || !candidate.content.parts){
    if(candidate && candidate.finishReason === 'SAFETY'){
      throw new Error('تم حظر الرد من قبل معايير الأمان التابعة لـ Google.');
    }
    if(candidate && candidate.finishReason === 'MAX_TOKENS'){
      throw new Error('تم استهلاك حد الرموز (Tokens) بالكامل قبل اكتمال الرد.');
    }
    throw new Error('لم يُرجع نموذج Gemini أي محتوى في الرد.');
  }

  const parts = candidate.content.parts || [];
  let visibleText = '';
  for(const p of parts){
    if(p.text && !p.thought){
      visibleText += p.text;
    }
  }
  if(!visibleText.trim()){
    visibleText = parts.map(p => p.text || '').join('').trim();
  }

  if(!visibleText.trim()){
    if(candidate.finishReason === 'MAX_TOKENS'){
      throw new Error('تم استهلاك حد الرموز أثناء تفكير النموذج (Thinking). يرجى زيادة حد الرموز أو استخدام gemini-2.5-flash-lite.');
    }
    throw new Error('لم يُرجع نموذج Gemini أي محتوى في الرد.');
  }

  return visibleText.trim();
}

async function testGeminiConnection(apiKey, model){
  const start = Date.now();
  const testApiKey = (apiKey || getGeminiSettings().apiKey || '').trim();
  const testModel = model || getGeminiSettings().model || 'gemini-2.5-flash';

  if(!testApiKey){
    throw new Error('يرجى كتابة أو لصق مفتاح API أولاً لتجربة الاتصال.');
  }

  const prompt = 'اختبار اتصال سريع: رد بكلمة واحدة فقط: "متصل"';
  const reply = await callGeminiAI({
    apiKey: testApiKey,
    model: testModel,
    prompt: prompt,
    temperature: 0.1,
    maxTokens: 1000
  });

  const latencyMs = Date.now() - start;
  return {
    success: true,
    latencyMs: latencyMs,
    reply: reply.trim(),
    model: testModel
  };
}

async function generateSmartCostEstimateDraft(rawR, currentNotes = ''){
  const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
  const dCat = (r.device && r.device.category) || 'جهاز';
  const dBrand = r.device ? (r.device.brand === 'أخرى' ? r.device.brandOther : r.device.brand) : '';
  const dModel = (r.device && r.device.model) || '';
  const faults = Array.isArray(r.faults) ? r.faults.join('، ') : String(r.faults || 'غير محدد');

  const prompt = `أنت مهندس صيانة إلكترونيات وأجهزة محترف في مركز صيانة ميكروتك (MicroTech).
المطلوب: صياغة تقرير فحص وتشخيص فني للعطل موجه للعميل مباشرة في رسالة مقايسة التكلفة بالواتساب.

بيانات الجهاز:
- نوع الجهاز: ${dCat}
- الماركة والموديل: ${dBrand} ${dModel}
- العطل والشكوى المسجلة: ${faults}
- ملاحظات الفحص الحالية للمهندس: ${currentNotes || 'لا توجد ملاحظات إضافية'}

الشروط والتعليمات:
1. اكتب التقرير بلغة عربية احترافية وواضحة ومبسطة يفهمها العميل العادي وتقنعه بسبب التكلفة وضرورة الإصلاح.
2. اجعل الصياغة في حدود 2 إلى 4 أسطر فقط.
3. وضّح الخلل الفني وما سيتم عمله في الصيانة (مثال: فحص وتغيير المكونات التالفة بدائرة الباور/الشحن، عمل شبلنة أو تغيير آي سي، فحص مسارات الفولت، عمل اختبارات الإجهاد والحرارة).
4. لا تضع أي ترحيبات أو تحيات أو توقيعات، أخرج فقط نص التقرير المباشر.`;

  try {
    const drafted = await callGeminiAI({ prompt, maxTokens: 1500, temperature: 0.4 });
    return { text: drafted.trim().replace(/^["']|["']$/g, ''), source: 'ai' };
  } catch(err) {
    console.warn('Gemini API call failed or no key set, falling back to offline expert hardware diagnosis engine:', err);
    return {
      text: generateOfflineExpertCostDraft(r, currentNotes),
      source: 'offline_template',
      error: err && err.message ? err.message : ''
    };
  }
}

function generateOfflineExpertCostDraft(r, currentNotes = '') {
  const combined = ((r.faults ? (Array.isArray(r.faults) ? r.faults.join(' ') : String(r.faults)) : '') + ' ' + (r.notes || '') + ' ' + (currentNotes || '')).toLowerCase();

  if (combined.includes('باور') || combined.includes('power') || combined.includes('شورت') || combined.includes('ماس') || combined.includes('فاصل') || combined.includes('قفل') || combined.includes('dead')) {
    return 'تم فحص الدوائر الإلكترونية الرئيسية ومسارات الجهد العالي (19V)، وتبين وجود ماس كهربائي (شورت) مع تلف في عناصر التغذية الرئيسية (موسفتات الدخل ومكثفات التنعيم). تتطلب الصيانة إزالة القصر، استبدال القطع التالفة بقطع أصلية، ومراجعة استقرار خطوط التغذية لحماية المعالج واللوحة الأم.';
  }
  if (combined.includes('مية') || combined.includes('ماء') || combined.includes('سائل') || combined.includes('عصير') || combined.includes('شاي') || combined.includes('قهوة') || combined.includes('liquid') || combined.includes('water')) {
    return 'تبين بعد الفحص الميكروسكوبي وجود آثار تسريب سوائل وأكسدة على مسارات التغذية ومكونات اللوحة الأم. تتطلب الصيانة تفكيك الجهاز بالكامل، تنظيف الأكسدة كيميائياً بالموجات فوق الصوتية، معالجة المسارات المتآكلة، واستبدال المقاومات والمكثفات المتضررة لضمان عدم حدوث قصر مستقبلي.';
  }
  if (combined.includes('شاشة') || combined.includes('screen') || combined.includes('عرض') || combined.includes('display') || combined.includes('فلاتة') || combined.includes('مكسور') || combined.includes('خطوط')) {
    return 'تم فحص دائرة العرض وإشارة الفيديو، وتبين وجود كسر/تلف في بنية الشاشة الداخلية مع حاجة لفحص فلاتة نقل الإشارة (EDP Cable) ومسارات الإضاءة الخلفية (Backlight Circuit). تشمل الصيانة تركيب شاشة بديلة أصلية مطابقة للمواصفات ومعايرة الألوان والإضاءة واختبار ثبات العرض.';
  }
  if (combined.includes('حرارة') || combined.includes('سخونة') || combined.includes('مروحة') || combined.includes('صوت عالي') || combined.includes('fan') || combined.includes('يطفي') || combined.includes('heat')) {
    return 'أظهر الفحص ارتفاعاً حرجاً في درجات حرارة المعالج والشريحة الرسومية نتيجة جفاف المعجون الحراري وانسداد مسارات التبريد وتهالك مروحة التبريد. تتطلب الصيانة صيانة نظام التبريد بالكامل، تنظيف غرف الطرد الحراري، وضع معجون حراري احترافي عالي الكفاءة، واختبار استقرار الجهاز تحت الضغط (Stress Test).';
  }
  if (combined.includes('شحن') || combined.includes('بطارية') || combined.includes('سوكت') || combined.includes('شاحن') || combined.includes('dc') || combined.includes('jack') || combined.includes('charge')) {
    return 'تم فحص دائرة الشحن ومنظومة الطاقة، وتبين وجود تلف/خلخلة في منفذ الشحن (DC Power Jack) مع عدم استقرار في إشارة الشحن الواصلة لآي سي إدارة الطاقة (Charging IC). تتطلب الصيانة صيانة وتثبيت منفذ الشحن واستبدال المكونات التالفة لضمان الشحن السليم وحماية البطارية.';
  }
  if (combined.includes('بايوس') || combined.includes('bios') || combined.includes('شاشة سوداء') || combined.includes('black screen') || combined.includes('رمشة')) {
    return 'أظهر الفحص تلفاً في البرمجة الثابتة لشريحة البايوْس (Corrupted BIOS Firmware) مما يمنع إتمام دورة الإقلاع الأولي للوحة الأم (POST). تتطلب الصيانة إعادة برمجة وشحن شريحة الـ BIOS بملف أصلي متوافق مع الموديل والسيريال وفحص مسارات الفولت المغذية للشريحة (3.3V / 1.8V).';
  }
  if (combined.includes('ssd') || combined.includes('هارد') || combined.includes('بطء') || combined.includes('ram') || combined.includes('رام')) {
    return 'تم فحص قطاعات التخزين ومنظومة الذاكرة، وتبين وجود قطاعات تالفة/بطء شديد في استجابة وحدة التخزين مما يؤثر على كفاءة واستقرار النظام. تشمل الصيانة تركيب وحدة تخزين سريعة SSD/M.2 متوافقة، نقل البيانات المهمة، وتهيئة بيئة تشغيل مستقرة وخالية من أخطاء الذاكرة.';
  }

  return 'تم إجراء الفحص الأولي للقطع الحيوية للجهاز وحصر الخلل في دوائر التشغيل والتحكم. تشمل أعمال الصيانة فحص المكونات التالفة واستبدالها ومراجعة دوائر الحماية واختبار أداء الجهاز بالكامل لضمان التشغيل المستقر والمعتمد.';
}

async function generateAiDiagnosis(rawR, additionalNotes = ''){
  const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
  const dCat = (r.device && r.device.category) || 'جهاز';
  const dBrand = r.device ? (r.device.brand === 'أخرى' ? r.device.brandOther : r.device.brand) : '';
  const dModel = (r.device && r.device.model) || '';
  const faults = Array.isArray(r.faults) ? r.faults.join('، ') : String(r.faults || 'غير محدد');
  const existingNotes = r.notes || r.faultNotes || '';
  const bl = (r.device && r.device.benchLog) || {};
  const benchLines = [
    bl.boardCode ? `كود البوردة: ${bl.boardCode}` : '',
    bl.psuBefore ? `سحب الباور قبل: ${bl.psuBefore}` : '',
    bl.psuAfter ? `سحب الباور بعد: ${bl.psuAfter}` : '',
    bl.shortedRail ? `الخط/الشورت: ${bl.shortedRail}` : '',
    bl.icReplaced ? `الـ IC المستبدل: ${bl.icReplaced}` : '',
    bl.biosFirmware ? `إصدار BIOS/FW: ${bl.biosFirmware}` : ''
  ].filter(Boolean).join(' | ');
  const qaMap = (r.device && r.device.qaChecklist) || {};
  const qaFailed = Object.keys(qaMap).filter(k => qaMap[k] === 'fail');
  const qaNote = qaFailed.length ? `فحوصات مبدئية تالفة عند الاستلام: ${qaFailed.join(', ')}` : '';

  const prompt = `أنت الخبير الفني وكبير مهندسي الصيانة والإلكترونيات لمركز ميكروتك (MicroTech).
قم بإجراء تحليل تشخيصي فني دقيق لجهاز الصيانة التالي وقدم دليلاً عملياً يساعد فني الصيانة على طاولة الفحص:

بيانات الجهاز:
- نوع الجهاز: ${dCat}
- الماركة: ${dBrand}
- الموديل: ${dModel}
- الأعطال والشكوى المسجلة: ${faults}
- ملاحظات الاستلام: ${existingNotes || 'لا توجد'}
${benchLines ? `- قياسات طاولة الفحص (Bench Log): ${benchLines}` : ''}
${qaNote ? `- ${qaNote}` : ''}
${additionalNotes ? `- ملاحظات وقياسات إضافية من الفني: ${additionalNotes}` : ''}

المطلوب تقديم تحليل فني غني ومنظم يشمل الأقسام التالية بوضوح:
### 1. الأسباب المحتملة للعطل (Root Causes)
مرتبة من الأكثر شيوعاً في هذا الموديل إلى الأقل شيوعاً.

### 2. خطوات الفحص والقياس العملي (Bench Diagnostic Steps)
خطوات محددة للقياس بالآفوميتر وملاحظة سحب الأمبير بالباور سبلاي مع الفولتيات المتوقعة (مثل: 19V, 5V, 3.3V, 1.05V, VCORE...).

### 3. القطع والمكونات المشتبه بتلفها (Suspect Components)
الدوائر المتهمة (آي سي شحن، آي سي باور، موسفتات الدخل، رامات، مكثفات تانتاليوم أو سيراميك، شورت صريح، أو عطل شحنة بايوْس BIOS).

### 4. بدائل وحلول مقترحة ونصائح وقائية
أرقام بدائل مشهورة، نصائح للحرارة واللحام، واختبار ما بعد الإصلاح.

### 5. تقرير مقترح للعميل
صياغة مبسطة ومقنعة تشرح للعميل سبب العطل وضرورة الصيانة ليتم وضعها في مقايسة التكلفة.`;

  return await callGeminiAI({ prompt, maxTokens: 2500, temperature: 0.6 });
}

function openAiDiagnosisModal(rawR){
  if(!rawR){
    showToast('لم يتم تحديد إيصال الصيانة', 'error');
    return;
  }
  const r = (typeof normalizeReceipt === 'function') ? (normalizeReceipt(rawR) || rawR) : rawR;
  const cfg = getGeminiSettings();

  const prevModal = document.getElementById('aiDiagnosisModal');
  if(prevModal) prevModal.remove();

  const rNum = String(r.receiptNumber || r.ReceiptNumber || '');
  const cName = (typeof formatCustomerFullName === 'function') ? formatCustomerFullName(r) : ((r.customer && r.customer.name) || extractCustomerName(r) || 'عميل');
  const dCat = (r.device && r.device.category) || 'جهاز';
  const dBrand = r.device ? (r.device.brand === 'أخرى' ? r.device.brandOther : r.device.brand) : '';
  const dModel = (r.device && r.device.model) || '';
  const faults = Array.isArray(r.faults) ? r.faults.join('، ') : String(r.faults || 'غير محدد');

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'aiDiagnosisModal';
  overlay.style.zIndex = '12000';

  let chatHistory = [];
  let lastDiagnosisText = '';

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:760px;max-height:92vh;display:flex;flex-direction:column;padding:20px;border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,0.3);">
      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:12px;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:36px;height:36px;border-radius:8px;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;">${getSvgIcon("tool", 18)}</div>
          <div>
            <h3 style="margin:0;font-size:16px;color:var(--ink);display:flex;align-items:center;gap:8px;">
              المساعد الذكي لتشخيص الأعطال
              <span class="mono" style="background:rgba(124,58,237,0.1);color:#6d28d9;font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;border:1px solid rgba(124,58,237,0.25);">
                ${escapeHtml(cfg.model || 'gemini-2.5-flash')}
              </span>
            </h3>
            <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">
              تحليل إلكتروني متخصص • اقتراح القياسات والبدائل • مركز صيانة ميكروتك
            </div>
          </div>
        </div>
        <button class="btn btn-ghost btn-sm" id="closeAiDiagModal" aria-label="إغلاق" style="border-radius:50%;width:32px;height:32px;padding:0;display:flex;align-items:center;justify-content:center;">&times;</button>
      </div>

      <!-- Device Summary Bar -->
      <div style="background:var(--paper2);border:1px solid var(--line);border-radius:10px;padding:10px 14px;margin-bottom:10px;font-size:12.5px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div><b>الإيصال:</b> <span class="mono font-bold" style="color:var(--primary);direction:ltr;unicode-bidi:isolate;">#${escapeHtml(rNum)}</span> • <b>العميل:</b> ${escapeHtml(cName)}</div>
        <div><b>الجهاز:</b> <span style="font-weight:700;color:var(--ink);">${escapeHtml(dCat)} - ${escapeHtml(dBrand)} ${escapeHtml(dModel)}</span></div>
        <div style="width:100%;background:var(--paper);padding:6px 10px;border-radius:6px;border:1px dashed var(--line);font-size:12px;margin-top:2px;">
          <b style="color:var(--amber-text);">العطل المسجل:</b> ${escapeHtml(faults)}
        </div>
      </div>

      <!-- Odoo 20 Action-Oriented AI Agent + Historical Workshop Memory (Works Online & Offline) -->
      <div id="aiAgentMemoryPanel" style="background:linear-gradient(135deg,rgba(113,75,103,0.06),rgba(124,58,237,0.05));border:1px solid rgba(113,75,103,0.25);border-radius:10px;padding:10px 12px;margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <b style="font-size:12.5px;color:#5b21b6;display:inline-flex;align-items:center;gap:5px;">✨ وكيل الصيانة الذكي (ذاكرة الورشة + توليد مقايسة باعتماد مسبق)</b>
          <button type="button" class="btn btn-xs btn-primary" id="aiAgentDraftQuoteBtn" style="background:linear-gradient(135deg,#714B67,#7c3aed);border:none;font-weight:800;">
            ⚡ تجهيز مسودة مقايسة وقطع (اعتماد قبل التطبيق)
          </button>
        </div>
        ${(() => {
          const similar = (typeof findSimilarSolvedReceipts === 'function') ? findSimilarSolvedReceipts(r, state.receipts || [], 3) : [];
          const compat = (typeof findCompatibleInventoryParts === 'function') ? findCompatibleInventoryParts(r, state.inventory || [], 4) : [];
          return `
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;font-size:11.5px;">
              <div style="background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:8px 10px;">
                <div style="font-weight:800;color:var(--ink);margin-bottom:4px;">🧠 حالات مشابهة تم حلها سابقاً (${similar.length}):</div>
                ${similar.length === 0 ? '<div style="color:var(--ink-secondary);font-size:11px;">لا توجد حالات مطابقة مسجلة بعد لهذا الموديل/العطل.</div>' : similar.map(s => `
                  <div style="padding:4px 0;border-bottom:1px dashed var(--line);">
                    <b class="mono" style="color:var(--primary);">#${escapeHtml(s.receiptNumber)}</b> — ${escapeHtml(s.device)}
                    <div style="font-size:10.5px;color:var(--ink-secondary);">التكلفة: <b class="mono">${Number(s.totalCost || 0).toLocaleString()} ج.م</b> ${s.benchAction ? '• ' + escapeHtml(s.benchAction.slice(0, 65)) : ''}</div>
                  </div>
                `).join('')}
              </div>
              <div style="background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:8px 10px;">
                <div style="font-weight:800;color:var(--ink);margin-bottom:4px;">📦 قطع غيار متوافقة متاحة بالمخزن (${compat.length}):</div>
                ${compat.length === 0 ? '<div style="color:var(--ink-secondary);font-size:11px;">لا توجد قطع مطابقة بالمخزن حالياً.</div>' : compat.map(it => `
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:3px 0;border-bottom:1px dashed var(--line);gap:6px;">
                    <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(it.Name)} <small class="mono" style="color:#047857;">(×${Number(it.Quantity || 0)})</small></span>
                    <b class="mono" style="color:var(--primary);flex-shrink:0;">${Number(it.SellPrice || it.PurchasePrice || 0).toLocaleString()} ج.م</b>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        })()}
      </div>

      <!-- Diagnostic Body Container (Scrollable) -->
      <div id="aiDiagBody" style="flex:1;overflow-y:auto;padding-left:6px;padding-right:6px;margin-bottom:14px;min-height:220px;">
        ${!cfg.apiKey ? `
          <div style="background:rgba(245,158,11,0.06);border:1px solid rgba(245,158,11,0.3);border-radius:12px;padding:24px;text-align:center;margin:20px 0;">
            <div style="display:flex;justify-content:center;margin-bottom:10px;">${getSvgIcon("key", 36)}</div>
            <h4 style="margin:0 0 8px 0;font-size:16px;color:var(--ink);">مفتاح Google Gemini API غير مضبوط</h4>
            <p style="font-size:13px;color:var(--ink-secondary);max-width:460px;margin:0 auto 16px auto;line-height:1.6;">
              للاستفادة من ميزات الذكاء الاصطناعي في تشخيص الأعطال وصياغة تقارير المقايسة، يرجى إدخال مفتاح API الخاص بك. يمكنك استخراجه مجاناً في دقيقة واحدة من Google AI Studio.
            </p>
            <div style="display:flex;justify-content:center;gap:10px;">
              <button class="btn btn-primary font-bold" id="goToAiSettingsBtn">
                ${getSvgIcon("settings", 14)} الانتقال إلى إعدادات الذكاء الاصطناعي
              </button>
            </div>
          </div>
        ` : `
          <div id="aiLoadingBox" style="text-align:center;padding:40px 20px;">
            <div class="spinner" style="width:36px;height:36px;border-width:3px;border-color:rgba(124,58,237,0.2);border-top-color:#7c3aed;margin:0 auto 14px auto;"></div>
            <div style="font-weight:700;font-size:14px;color:var(--ink);">جاري تحليل العطل بواسطة Gemini AI...</div>
            <div style="font-size:12px;color:var(--ink-secondary);margin-top:4px;">يتم الآن فحص الأعطال المحتملة ومسارات القياس للموديل ${escapeHtml(dBrand)} ${escapeHtml(dModel)}</div>
          </div>
          <div id="aiResultContent" style="display:none;background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:16px 18px;font-size:13px;line-height:1.7;"></div>
        `}
      </div>

      <!-- Quick Action Buttons -->
      <div id="aiActionButtons" style="display:none;gap:8px;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line);margin-bottom:10px;">
        <button type="button" class="btn btn-xs" id="insertToNotesBtn" style="background:#059669;color:#fff;font-weight:700;border:none;border-radius:6px;display:inline-flex;align-items:center;gap:4px;">
          ${getSvgIcon("fileText", 13)} إدراج في ملاحظات الإيصال
        </button>
        <button type="button" class="btn btn-xs" id="openEstFromAiBtn" style="background:#0284c7;color:#fff;font-weight:700;border:none;border-radius:6px;display:inline-flex;align-items:center;gap:4px;">
          ${getSvgIcon("wallet", 13)} فتح مقايسة التكلفة
        </button>
        <button type="button" class="btn btn-xs btn-ghost" id="copyAiResultBtn" style="border-radius:6px;display:inline-flex;align-items:center;gap:4px;">
          ${getSvgIcon("copy", 13)} نسخ التحليل
        </button>
        <button type="button" class="btn btn-xs btn-ghost" id="reDiagnoseBtn" style="border-radius:6px;margin-right:auto;display:inline-flex;align-items:center;gap:4px;">
          ${getSvgIcon("refresh", 13)} إعادة التشخيص
        </button>
      </div>

      <!-- Technician Follow-Up Chat Box -->
      <div id="aiChatBoxWrap" style="display:none;background:var(--paper2);border:1px solid var(--line);border-radius:12px;padding:10px 12px;">
        <div style="font-size:11.5px;font-weight:700;color:var(--ink-secondary);margin-bottom:6px;display:flex;align-items:center;gap:6px;">
          <span>${getSvgIcon("message", 14)}</span> استشارة ومتابعة فنية للفني (Technician Live Bench Q&A):
        </div>
        <div id="aiChatThread" style="max-height:140px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:8px;font-size:12px;"></div>
        <div style="display:flex;gap:8px;">
          <input type="text" id="aiFollowUpInput" placeholder="اكتب استفساراً للفحص (مثلاً: قست خط 3.3V ولقيت شورت، أو ما هو بديل آي سي الشحن؟)..." style="flex:1;font-size:12.5px;padding:7px 10px;border-radius:8px;">
          <button type="button" class="btn btn-primary btn-sm" id="sendAiFollowUpBtn" style="background:#7c3aed;border-color:#7c3aed;padding:0 14px;font-weight:700;">
            إرسال
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('#closeAiDiagModal').onclick = () => overlay.remove();

  // Wire Action-Oriented AI Agent Draft Quote button (works both with Gemini & offline fallback!)
  const draftQuoteBtn = overlay.querySelector('#aiAgentDraftQuoteBtn');
  if(draftQuoteBtn){
    draftQuoteBtn.onclick = () => openAiAgentQuoteApprovalModal(r, () => {
      overlay.remove();
      if(typeof openReceiptDetail === 'function') openReceiptDetail(r);
    });
  }

  const goToSettingsBtn = overlay.querySelector('#goToAiSettingsBtn');
  if(goToSettingsBtn){
    goToSettingsBtn.onclick = () => {
      overlay.remove();
      state.currentSection = 'settings';
      state.settingsTab = 'ai';
      render();
    };
    return;
  }

  const aiLoadingBox = overlay.querySelector('#aiLoadingBox');
  const aiResultContent = overlay.querySelector('#aiResultContent');
  const aiActionButtons = overlay.querySelector('#aiActionButtons');
  const aiChatBoxWrap = overlay.querySelector('#aiChatBoxWrap');
  const aiChatThread = overlay.querySelector('#aiChatThread');
  const followUpInput = overlay.querySelector('#aiFollowUpInput');
  const sendFollowUpBtn = overlay.querySelector('#sendAiFollowUpBtn');

  async function runDiagnosis(){
    if(aiLoadingBox){
      aiLoadingBox.style.display = 'block';
      aiLoadingBox.innerHTML = `
        <div class="spinner" style="width:36px;height:36px;border-width:3px;border-color:rgba(124,58,237,0.2);border-top-color:#7c3aed;margin:0 auto 14px auto;"></div>
        <div style="font-weight:700;font-size:14px;color:var(--ink);">جاري تحليل العطل بواسطة Gemini AI...</div>
        <div style="font-size:12px;color:var(--ink-secondary);margin-top:4px;">يتم الآن فحص الأعطال المحتملة ومسارات القياس للموديل ${escapeHtml(dBrand)} ${escapeHtml(dModel)}</div>
      `;
    }
    if(aiResultContent) aiResultContent.style.display = 'none';
    if(aiActionButtons) aiActionButtons.style.display = 'none';
    if(aiChatBoxWrap) aiChatBoxWrap.style.display = 'none';

    try {
      const diagText = await generateAiDiagnosis(r);
      lastDiagnosisText = diagText;

      chatHistory = [
        { role: 'user', parts: [{ text: `قم بتحليل عطل الجهاز: ${dCat} ${dBrand} ${dModel}، العطل: ${faults}` }] },
        { role: 'model', parts: [{ text: diagText }] }
      ];

      if(aiLoadingBox) aiLoadingBox.style.display = 'none';
      if(aiResultContent){
        aiResultContent.innerHTML = renderAiMarkdownToHtml(diagText);
        aiResultContent.style.display = 'block';
      }
      if(aiActionButtons) aiActionButtons.style.display = 'flex';
      if(aiChatBoxWrap) aiChatBoxWrap.style.display = 'block';
    } catch(err){
      if(aiLoadingBox){
        aiLoadingBox.innerHTML = `
          <div style="background:rgba(239,68,68,0.06);border:1px solid rgba(239,68,68,0.3);border-radius:10px;padding:18px;text-align:center;">
            <div style="display:flex;justify-content:center;margin-bottom:8px;">${getSvgIcon("alert", 32)}</div>
            <div style="font-weight:700;color:var(--red);margin-bottom:6px;">تعذر إتمام التحليل الذكي</div>
            <div style="font-size:12.5px;color:var(--ink-secondary);line-height:1.5;">${escapeHtml(err.message || 'حدث خطأ غير متوقع')}</div>
            <button class="btn btn-ghost btn-sm" id="retryAiDiagBtn" style="margin-top:12px;color:var(--primary);">${getSvgIcon("refresh", 13)} إعادة المحاولة</button>
          </div>
        `;
        const retryBtn = overlay.querySelector('#retryAiDiagBtn');
        if(retryBtn) retryBtn.onclick = runDiagnosis;
      }
    }
  }

  const insertToNotesBtn = overlay.querySelector('#insertToNotesBtn');
  if(insertToNotesBtn){
    insertToNotesBtn.onclick = async () => {
      if(!lastDiagnosisText) return;
      const summaryLine = `[تشخيص AI - ${new Date().toLocaleDateString('ar-EG')}]: ${lastDiagnosisText.replace(/\n+/g, ' ').substring(0, 300)}...`;
      r.faultNotes = (r.faultNotes ? r.faultNotes + '\n\n' : '') + summaryLine;
      r.updatedAt = new Date().toISOString();
      const idx = (state.receipts || []).findIndex(x => String(x.id) === String(r.id));
      if(idx > -1) state.receipts[idx] = r;
      setCache('receipts', state.receipts);
      try {
        const res = await saveReceiptRemote(r);
        if(res && (res.queued || res.offline)){
          showToast('تم إدراج ملخص التشخيص محلياً وفي طابور المزامنة', 'warning');
        } else {
          showToast('تم إدراج ملخص التشخيص في ملاحظات الفحص بالإيصال بنجاح', 'success');
        }
      } catch(e){
        showToast('تم الحفظ محلياً فقط — تعذرت المزامنة: ' + (e.message || e), 'warning');
      }
    };
  }

  const openEstFromAiBtn = overlay.querySelector('#openEstFromAiBtn');
  if(openEstFromAiBtn){
    openEstFromAiBtn.onclick = () => {
      overlay.remove();
      openCostEstimateModal(r);
    };
  }

  const copyAiResultBtn = overlay.querySelector('#copyAiResultBtn');
  if(copyAiResultBtn){
    copyAiResultBtn.onclick = () => {
      if(!lastDiagnosisText) return;
      navigator.clipboard.writeText(lastDiagnosisText).then(() => {
        showToast('تم نسخ التحليل بالكامل إلى الحافظة', 'success');
      }).catch(() => {
        showToast('تعذر النسخ تلقائياً', 'error');
      });
    };
  }

  const reDiagnoseBtn = overlay.querySelector('#reDiagnoseBtn');
  if(reDiagnoseBtn){
    reDiagnoseBtn.onclick = runDiagnosis;
  }

  async function handleFollowUp(){
    const q = (followUpInput.value || '').trim();
    if(!q) return;

    followUpInput.value = '';
    followUpInput.disabled = true;
    sendFollowUpBtn.disabled = true;

    const userBubble = document.createElement('div');
    userBubble.style.cssText = 'background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:6px 10px;margin-bottom:4px;border-right:3px solid var(--primary);align-self:flex-end;max-width:85%;';
    userBubble.innerHTML = `<b style="color:var(--primary);font-size:11px;">الفني:</b> <span>${escapeHtml(q)}</span>`;
    aiChatThread.appendChild(userBubble);

    const aiBubble = document.createElement('div');
    aiBubble.style.cssText = 'background:rgba(124,58,237,0.06);border:1px solid rgba(124,58,237,0.25);border-radius:8px;padding:6px 10px;margin-bottom:4px;border-left:3px solid #7c3aed;max-width:92%;';
    aiBubble.innerHTML = `<b style="color:#7c3aed;font-size:11px;">المساعد الذكي:</b> <span class="mono">جاري المعالجة...</span>`;
    aiChatThread.appendChild(aiBubble);
    aiChatThread.scrollTop = aiChatThread.scrollHeight;

    chatHistory.push({ role: 'user', parts: [{ text: q }] });

    try {
      const reply = await callGeminiAI({
        contents: chatHistory,
        maxTokens: 1000,
        temperature: 0.5
      });
      chatHistory.push({ role: 'model', parts: [{ text: reply }] });
      aiBubble.innerHTML = `<b style="color:#7c3aed;font-size:11px;">المساعد الذكي:</b> <div>${renderAiMarkdownToHtml(reply)}</div>`;
    } catch(err){
      aiBubble.innerHTML = `<b style="color:var(--red);font-size:11px;">خطأ:</b> <span style="color:var(--red);">${escapeHtml(err.message || 'تعذر الحصول على إجابة')}</span>`;
    } finally {
      followUpInput.disabled = false;
      sendFollowUpBtn.disabled = false;
      followUpInput.focus();
      aiChatThread.scrollTop = aiChatThread.scrollHeight;
    }
  }

  if(sendFollowUpBtn && followUpInput){
    sendFollowUpBtn.onclick = handleFollowUp;
    followUpInput.onkeydown = (e) => {
      if(e.key === 'Enter'){
        e.preventDefault();
        handleFollowUp();
      }
    };
  }

  runDiagnosis();
}

window.openAiDiagnosisModalDirect = function(safeId, rNum){
  const r = findReceiptByIdOrNum(safeId, rNum);
  if(r) openAiDiagnosisModal(r);
  else showToast('لم يتم العثور على الإيصال المطلوب', 'error');
};

/* ============================================================
   Odoo 20 Action-Oriented AI Agent: Approval-Before-Apply Quote Builder
   ============================================================ */
async function openAiAgentQuoteApprovalModal(receipt, onApplied){
  if(!receipt) return;
  const prev = document.getElementById('aiAgentApprovalModal');
  if(prev) prev.remove();

  const overlay = document.createElement('div');
  overlay.id = 'aiAgentApprovalModal';
  overlay.className = 'modal-overlay';
  overlay.style.zIndex = '12650';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:600px;padding:20px;border-radius:14px;">
      <div style="text-align:center;padding:30px 10px;">
        <div class="spinner" style="width:32px;height:32px;margin:0 auto 12px;"></div>
        <b style="font-size:14px;">جاري تجهيز مسودة المقايسة والقطع المقترحة...</b>
        <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:4px;">لن يتم تعديل أي بيانات قبل موافقتك الصريحة</div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const similar = (typeof findSimilarSolvedReceipts === 'function') ? findSimilarSolvedReceipts(receipt, state.receipts || [], 4) : [];
  const compat = (typeof findCompatibleInventoryParts === 'function') ? findCompatibleInventoryParts(receipt, state.inventory || [], 5) : [];
  const dBrand = receipt.device ? (receipt.device.brand === 'أخرى' ? receipt.device.brandOther : receipt.device.brand) : '';
  const dModel = (receipt.device && receipt.device.model) || '';
  const faults = Array.isArray(receipt.faults) ? receipt.faults.join('، ') : String(receipt.faults || '');

  let plan = null;
  let sourceLabel = 'ذاكرة الورشة المحلية (Offline)';

  try {
    const prompt = `أنت وكيل صيانة ERP محترف. أعد JSON فقط بدون أي نص خارجي يصف مسودة مقايسة للجهاز:
الجهاز: ${(receipt.device && receipt.device.category) || ''} ${dBrand} ${dModel}
الأعطال: ${faults}
حالات سابقة مشابهة: ${JSON.stringify(similar)}
قطع متاحة في المخزن: ${JSON.stringify(compat.map(c => ({ id: c.ID, name: c.Name, sellPrice: c.SellPrice, costPrice: c.PurchasePrice, qty: c.Quantity })))}
أرجع JSON بالشكل الدقيق:
{"serviceItems":[{"desc":"...","price":300}],"suggestedParts":[{"itemId":"","name":"...","qty":1,"sellPrice":0,"costPrice":0}],"customerReport":"تقرير مختصر للعميل"}`;
    const raw = await callGeminiAI({ prompt, responseMimeType: 'application/json', maxTokens: 1200, temperature: 0.3 });
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    plan = JSON.parse(cleaned);
    sourceLabel = 'Gemini AI Agent';
  } catch (e) {
    // Smart Offline Agent fallback using similar solved cases & compatible inventory
    const avgCost = similar.length
      ? Math.round(similar.reduce((s, x) => s + (Number(x.totalCost) || 0), 0) / similar.length)
      : 350;
    plan = {
      serviceItems: [{ desc: `فحص وصيانة: ${faults || 'أعمال صيانة فنية'}`, price: Math.max(100, avgCost) }],
      suggestedParts: compat.slice(0, 2).map(it => ({
        itemId: it.ID || '',
        name: it.Name || 'قطعة غيار',
        qty: 1,
        sellPrice: Number(it.SellPrice || it.PurchasePrice || 0),
        costPrice: Number(it.PurchasePrice || 0)
      })),
      customerReport: generateOfflineExpertCostDraft(receipt, receipt.faultNotes || '')
    };
  }

  const svcList = Array.isArray(plan.serviceItems) ? plan.serviceItems : [];
  const partList = Array.isArray(plan.suggestedParts) ? plan.suggestedParts : [];
  const custRep = String(plan.customerReport || '');

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:620px;padding:20px;border-radius:14px;max-height:90vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
        <div>
          <h3 style="margin:0;font-size:15.5px;font-weight:900;color:#5b21b6;">⚡ مراجعة واعتماد مسودة الوكيل الذكي (Approval Before Apply)</h3>
          <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">المصدر: <b>${escapeHtml(sourceLabel)}</b> • حدد البنود التي ترغب بإدراجها فعلياً في الإيصال #${escapeHtml(receipt.receiptNumber || '')}</div>
        </div>
        <button type="button" class="btn btn-ghost btn-xs" id="closeAiApprBtn">&times;</button>
      </div>

      <div style="margin-bottom:12px;">
        <b style="font-size:12px;display:block;margin-bottom:6px;">بنود الصيانة وأجور اليد المقترحة:</b>
        ${svcList.length === 0 ? '<div style="font-size:11.5px;color:var(--ink-secondary);">لا توجد بنود مقترحة.</div>' : svcList.map((s, idx) => `
          <label style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--paper2);margin-bottom:5px;cursor:pointer;">
            <span style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;">
              <input type="checkbox" class="ai-appr-svc" data-idx="${idx}" checked style="width:15px;height:15px;margin:0;">
              <span>${escapeHtml(s.desc || '')}</span>
            </span>
            <b class="mono" style="color:var(--primary);">${Number(s.price || 0).toLocaleString()} ج.م</b>
          </label>
        `).join('')}
      </div>

      <div style="margin-bottom:12px;">
        <b style="font-size:12px;display:block;margin-bottom:6px;">قطع الغيار المقترحة من المخزن:</b>
        ${partList.length === 0 ? '<div style="font-size:11.5px;color:var(--ink-secondary);">لا توجد قطع مقترحة.</div>' : partList.map((p, idx) => `
          <label style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--paper2);margin-bottom:5px;cursor:pointer;">
            <span style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;">
              <input type="checkbox" class="ai-appr-part" data-idx="${idx}" checked style="width:15px;height:15px;margin:0;">
              <span>${escapeHtml(p.name || '')} (×${Number(p.qty || 1)})</span>
            </span>
            <b class="mono" style="color:#047857;">${Number(p.sellPrice || 0).toLocaleString()} ج.م</b>
          </label>
        `).join('')}
      </div>

      <div class="field" style="margin-bottom:14px;">
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;cursor:pointer;">
          <input type="checkbox" id="aiApprReportChk" checked style="width:15px;height:15px;margin:0;">
          <span>إدراج تقرير الفحص الفني في ملاحظات الإيصال:</span>
        </label>
        <textarea id="aiApprReportTxt" rows="3" style="font-size:12px;margin-top:4px;">${escapeHtml(custRep)}</textarea>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--line);padding-top:10px;">
        <button type="button" class="btn btn-ghost btn-sm" id="cancelAiApprBtn">إلغاء</button>
        <button type="button" class="btn btn-primary btn-sm" id="confirmAiApprBtn" style="font-weight:800;padding:8px 16px;">اعتماد وتطبيق المحدد ✓</button>
      </div>
    </div>
  `;

  overlay.querySelector('#closeAiApprBtn').onclick = () => overlay.remove();
  overlay.querySelector('#cancelAiApprBtn').onclick = () => overlay.remove();
  overlay.querySelector('#confirmAiApprBtn').onclick = async () => {
    const prevSnap = JSON.parse(JSON.stringify({
      serviceItems: receipt.serviceItems || [],
      partsList: receipt.partsList || [],
      cost: receipt.cost || 0,
      partsCost: receipt.partsCost || 0,
      faultNotes: receipt.faultNotes || ''
    }));

    if(!Array.isArray(receipt.serviceItems)) receipt.serviceItems = [];
    if(!Array.isArray(receipt.partsList)) receipt.partsList = [];

    overlay.querySelectorAll('.ai-appr-svc:checked').forEach(cb => {
      const s = svcList[Number(cb.dataset.idx)];
      if(s) receipt.serviceItems.push({ desc: String(s.desc || ''), price: Number(s.price || 0) });
    });
    overlay.querySelectorAll('.ai-appr-part:checked').forEach(cb => {
      const p = partList[Number(cb.dataset.idx)];
      if(p) receipt.partsList.push({
        id: 'part_ai_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        itemId: p.itemId || '',
        name: String(p.name || ''),
        opType: 'add',
        qty: Math.max(1, Number(p.qty || 1)),
        costPrice: Number(p.costPrice || 0),
        sellPrice: Number(p.sellPrice || 0),
        warrantyDays: 30,
        isStockDeducted: false
      });
    });

    receipt.cost = receipt.serviceItems.reduce((s, x) => s + (Number(x.price) || 0), 0);
    if(typeof computeReceiptPartsTotals === 'function'){
      const pt = computeReceiptPartsTotals(receipt.partsList);
      receipt.partsCost = pt.sellTotal;
      receipt.partsBuyCost = pt.buyCostTotal;
    }
    if(overlay.querySelector('#aiApprReportChk')?.checked){
      const repText = (overlay.querySelector('#aiApprReportTxt')?.value || '').trim();
      if(repText) receipt.faultNotes = receipt.faultNotes ? (receipt.faultNotes + '\n' + repText) : repText;
    }
    if(typeof appendChatterEvent === 'function'){
      appendChatterEvent(receipt, { cat: 'comm', author: (state.user && state.user.name) || 'AI Agent', text: `تم اعتماد مسودة مقايسة الوكيل الذكي (${sourceLabel})` });
    }
    await saveReceiptRemote(receipt);
    overlay.remove();
    if(typeof showUndoToast === 'function'){
      showUndoToast('تم تطبيق بنود مسودة المقايسة بنجاح', async () => {
        Object.assign(receipt, prevSnap);
        await saveReceiptRemote(receipt);
        showToast('تم التراجع عن تطبيق مسودة الذكاء الاصطناعي', 'info');
      });
    } else {
      showToast('تم تطبيق مسودة المقايسة بنجاح', 'success');
    }
    if(typeof onApplied === 'function') onApplied(receipt);
  };
}

/* ============================================================
   AI Vision Intake OCR (Device Label / IMEI / Model Extractor)
   ============================================================ */
async function openAiIntakeOcrApprovalModal(imageDataUrl, onApproved){
  const prev = document.getElementById('aiIntakeOcrModal');
  if(prev) prev.remove();

  const overlay = document.createElement('div');
  overlay.id = 'aiIntakeOcrModal';
  overlay.className = 'modal-overlay';
  overlay.style.zIndex = '12680';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:520px;padding:20px;border-radius:14px;">
      <div style="text-align:center;padding:26px 10px;">
        <div class="spinner" style="width:32px;height:32px;margin:0 auto 12px;"></div>
        <b style="font-size:14px;">جاري قراءة بيانات الجهاز والملصق بالذكاء الاصطناعي (Vision OCR)...</b>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  let detected = { category: '', brand: '', model: '', serial: '', imei: '' };
  let ocrErr = '';

  try {
    const prompt = `اقرأ ملصق الجهاز أو الشاشة في الصورة وأرجع JSON فقط بالشكل:
{"category":"موبايل أو لابتوب أو كمبيوتر أو تابلت أو شاشة","brand":"الماركة بالإنجليزية","model":"الموديل الدقيق","serial":"السيريال إن وجد","imei":"رقم IMEI المكون من 15 رقم إن وجد"}`;
    const raw = await callGeminiAI({
      prompt,
      inlineImage: imageDataUrl,
      responseMimeType: 'application/json',
      maxTokens: 600,
      temperature: 0.1
    });
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    detected = Object.assign(detected, parsed || {});
  } catch (err) {
    ocrErr = (err && err.message) ? err.message : 'تعذر الاتصال بمحرك Vision OCR — يمكنك تعديل الحقول يدوياً أدناه.';
  }

  const checkImeiLuhn = (val) => {
    const digits = String(val || '').replace(/\D/g, '');
    if(digits.length !== 15) return false;
    let sum = 0;
    for(let i = 0; i < 15; i++){
      let d = parseInt(digits[i], 10);
      if(i % 2 === 1){ d *= 2; if(d > 9) d -= 9; }
      sum += d;
    }
    return sum % 10 === 0;
  };
  const imeiValid = detected.imei ? checkImeiLuhn(detected.imei) : null;
  const serialMatch = (detected.serial || detected.imei) && typeof findSerialInfo === 'function'
    ? findSerialInfo(detected.serial || detected.imei)
    : null;

  overlay.innerHTML = `
    <div class="modal-content" style="max-width:540px;padding:20px;border-radius:14px;max-height:90vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
        <h3 style="margin:0;font-size:15px;font-weight:900;color:#5b21b6;">📷 مراجعة واعتماد بيانات المسح الذكي (Vision OCR)</h3>
        <button type="button" class="btn btn-ghost btn-xs" id="closeOcrModBtn">&times;</button>
      </div>

      ${imageDataUrl ? `<div style="text-align:center;margin-bottom:10px;"><img src="${imageDataUrl}" alt="Device Label" style="max-height:130px;border-radius:8px;border:1px solid var(--line);object-fit:contain;"></div>` : ''}
      ${ocrErr ? `<div style="background:#fef3c7;border:1px solid #fbbf24;color:#92400e;border-radius:8px;padding:8px 10px;font-size:11.5px;margin-bottom:10px;">${escapeHtml(ocrErr)}</div>` : ''}
      ${serialMatch ? `<div style="background:#dcfce7;border:1px solid #86efac;color:#166534;border-radius:8px;padding:8px 10px;font-size:11.5px;margin-bottom:10px;">🛡️ تم العثور على هذا السيريال في سجل المبيعات والضمان! (${escapeHtml(serialMatch.ItemName || '')})</div>` : ''}

      <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
        <div class="grid2" style="gap:8px;">
          <div class="field" style="margin:0;"><label style="font-size:11.5px;">الفئة المقترحة</label><input type="text" id="ocrCat" value="${escapeHtml(detected.category || '')}" placeholder="موبايل / لابتوب"></div>
          <div class="field" style="margin:0;"><label style="font-size:11.5px;">الماركة</label><input type="text" id="ocrBrand" value="${escapeHtml(detected.brand || '')}" placeholder="Apple / Dell / HP"></div>
        </div>
        <div class="field" style="margin:0;"><label style="font-size:11.5px;">الموديل</label><input type="text" id="ocrModel" value="${escapeHtml(detected.model || '')}"></div>
        <div class="grid2" style="gap:8px;">
          <div class="field" style="margin:0;"><label style="font-size:11.5px;">السيريال (Serial)</label><input type="text" id="ocrSerial" class="mono" value="${escapeHtml(detected.serial || '')}"></div>
          <div class="field" style="margin:0;">
            <label style="font-size:11.5px;">IMEI ${imeiValid === true ? '<span style="color:#059669;">(صحيح ✓)</span>' : (imeiValid === false ? '<span style="color:#dc2626;">(تحقق من الرقم)</span>' : '')}</label>
            <input type="text" id="ocrImei" class="mono" value="${escapeHtml(detected.imei || '')}">
          </div>
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--line);padding-top:10px;">
        <button type="button" class="btn btn-ghost btn-sm" id="cancelOcrModBtn">إلغاء</button>
        <button type="button" class="btn btn-primary btn-sm" id="confirmOcrModBtn" style="font-weight:800;">اعتماد وتعبئة النموذج ✓</button>
      </div>
    </div>
  `;

  overlay.querySelector('#closeOcrModBtn').onclick = () => overlay.remove();
  overlay.querySelector('#cancelOcrModBtn').onclick = () => overlay.remove();
  overlay.querySelector('#confirmOcrModBtn').onclick = () => {
    const out = {
      category: overlay.querySelector('#ocrCat').value.trim(),
      brand: overlay.querySelector('#ocrBrand').value.trim(),
      model: overlay.querySelector('#ocrModel').value.trim(),
      serial: overlay.querySelector('#ocrSerial').value.trim(),
      imei: overlay.querySelector('#ocrImei').value.trim()
    };
    overlay.remove();
    if(typeof onApproved === 'function') onApproved(out);
  };
}

window.openAiAgentQuoteApprovalModal = openAiAgentQuoteApprovalModal;
window.openAiIntakeOcrApprovalModal = openAiIntakeOcrApprovalModal;
