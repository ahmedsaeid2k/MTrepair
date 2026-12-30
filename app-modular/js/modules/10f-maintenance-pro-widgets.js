/* ============================================================
   microERP — Maintenance Pro & Odoo 20 Interactive Widgets
   File: app-modular/js/modules/10f-maintenance-pro-widgets.js
   Provides:
   - Interactive 3x3 Pattern Lock Canvas & SVG renderer (hidden from customer)
   - HTML5 Touch/Mouse Digital Signature Pad
   - Pre-Intake Functional QA Checklist (category-aware, 3-state)
   - Mandatory Post-Repair QC Gate Modal (before "مكتمل")
   - Secure Delivery Protocol Modal (Recipient ID/OTP, Accessories, Signature, Auto-Wipe Password, Warranty from Delivery)
   - Multi-Tech Handoff Modal & Outsourced Repair Modal
   - Safe Part Delete vs DOA/RMA Choice Modal & Supplier RFQ Request Modal
   - Next Activity Scheduler (User or Role) & Quick Popover
   - Live Bench Timer Engine + Topbar Pill + Billable Labor Converter
   ============================================================ */

(function initMaintenanceProWidgets() {
  'use strict';

  function _todayIso() {
    return (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);
  }

  function _curUserName() {
    return (typeof state !== 'undefined' && state && state.user && state.user.name) ? state.user.name : 'نظام';
  }

  /* ---------------- 1. 3x3 Pattern Lock Canvas & SVG Renderer ---------------- */
  const PATTERN_COORDS = [
    null,
    { x: 25, y: 25 }, { x: 75, y: 25 }, { x: 125, y: 25 },
    { x: 25, y: 75 }, { x: 75, y: 75 }, { x: 125, y: 75 },
    { x: 25, y: 125 }, { x: 75, y: 125 }, { x: 125, y: 125 }
  ];

  function parsePatternSeq(seqStr) {
    return String(seqStr || '')
      .split(/[-,\s]+/)
      .map(n => parseInt(n, 10))
      .filter(n => n >= 1 && n <= 9);
  }

  function renderPatternLockSvg(seqStr, size) {
    const px = Number(size) || 96;
    const seq = parsePatternSeq(seqStr);
    let lines = '';
    for (let i = 1; i < seq.length; i++) {
      const a = PATTERN_COORDS[seq[i - 1]];
      const b = PATTERN_COORDS[seq[i]];
      if (a && b) {
        lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#714B67" stroke-width="5" stroke-linecap="round"/>`;
      }
    }
    let dots = '';
    for (let i = 1; i <= 9; i++) {
      const c = PATTERN_COORDS[i];
      const idx = seq.indexOf(i);
      const active = idx > -1;
      const isStart = idx === 0;
      dots += `
        <circle cx="${c.x}" cy="${c.y}" r="${active ? 11 : 7}" fill="${isStart ? '#059669' : (active ? '#714B67' : '#cbd5e1')}" stroke="${active ? '#fff' : '#94a3b8'}" stroke-width="2"/>
        ${active ? `<text x="${c.x}" y="${c.y + 4}" text-anchor="middle" font-size="10" font-weight="900" fill="#fff">${idx + 1}</text>` : ''}
      `;
    }
    return `<svg viewBox="0 0 150 150" width="${px}" height="${px}" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;display:block;">${lines}${dots}</svg>`;
  }

  function mountPatternLockCanvas(container, initialPattern, onChange) {
    if (!container) return;
    let seq = parsePatternSeq(initialPattern);
    let drawing = false;

    container.innerHTML = `
      <div class="mpro-pattern-wrap">
        <div class="mpro-pattern-board" style="position:relative;width:150px;height:150px;user-select:none;touch-action:none;">
          <div class="mpro-pattern-svg"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;flex:1;min-width:130px;">
          <div style="font-size:11.5px;font-weight:800;color:var(--ink);">اسحب أو انقر النقاط بالترتيب (1–9)</div>
          <div class="mono mpro-pattern-seq" style="font-size:12px;font-weight:800;color:var(--primary);direction:ltr;text-align:right;">${seq.length ? seq.join(' → ') : 'لم يُرسم نمط بعد'}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-ghost btn-xs mpro-pattern-clear" style="color:var(--red);">مسح النمط</button>
          </div>
          <div style="font-size:10px;color:var(--ink-secondary);">يظهر للفني وأمر الشغل فقط — مخفي من نسخة العميل وبوابة التتبع ويُمسح تلقائياً عند التسليم.</div>
        </div>
      </div>
    `;

    const board = container.querySelector('.mpro-pattern-board');
    const svgSlot = container.querySelector('.mpro-pattern-svg');
    const seqLbl = container.querySelector('.mpro-pattern-seq');

    function redraw() {
      const str = seq.join('-');
      svgSlot.innerHTML = renderPatternLockSvg(str, 150);
      seqLbl.textContent = seq.length ? seq.join(' → ') : 'لم يُرسم نمط بعد';
      if (typeof onChange === 'function') onChange(str);
    }

    function hitNode(clientX, clientY) {
      const rect = board.getBoundingClientRect();
      const rx = ((clientX - rect.left) / rect.width) * 150;
      const ry = ((clientY - rect.top) / rect.height) * 150;
      for (let i = 1; i <= 9; i++) {
        const c = PATTERN_COORDS[i];
        const dist = Math.hypot(rx - c.x, ry - c.y);
        if (dist <= 20) return i;
      }
      return 0;
    }

    function pushNode(n) {
      if (n >= 1 && n <= 9 && !seq.includes(n)) {
        seq.push(n);
        redraw();
      }
    }

    board.onpointerdown = (e) => {
      e.preventDefault();
      drawing = true;
      const n = hitNode(e.clientX, e.clientY);
      if (n) {
        if (seq.length >= 2 && seq.includes(n)) {
          seq = [n];
          redraw();
        } else {
          pushNode(n);
        }
      }
    };
    board.onpointermove = (e) => {
      if (!drawing) return;
      const n = hitNode(e.clientX, e.clientY);
      if (n) pushNode(n);
    };
    const endDraw = () => { drawing = false; };
    board.onpointerup = endDraw;
    board.onpointerleave = endDraw;

    container.querySelector('.mpro-pattern-clear').onclick = () => {
      seq = [];
      redraw();
    };

    redraw();
  }

  /* ---------------- 2. HTML5 Digital Signature Pad ---------------- */
  function mountSignaturePad(container, initialDataUrl, onChange, opts) {
    if (!container) return;
    const o = opts || {};
    const label = o.label || 'توقيع العميل الرقمي باللمس أو الماوس';
    const height = Number(o.height) || 110;

    container.innerHTML = `
      <div class="mpro-sig-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;">
          <span style="font-size:11.5px;font-weight:800;color:var(--ink);">${escapeHtml(label)}</span>
          <button type="button" class="btn btn-ghost btn-xs mpro-sig-clear" style="color:var(--red);padding:2px 8px;">مسح التوقيع</button>
        </div>
        <canvas class="mpro-sig-canvas" width="460" height="${height}" style="width:100%;height:${height}px;background:#fff;border:1.5px dashed var(--line-strong);border-radius:8px;cursor:crosshair;touch-action:none;display:block;"></canvas>
      </div>
    `;

    const canvas = container.querySelector('.mpro-sig-canvas');
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let isDown = false;
    let hasInk = false;

    if (initialDataUrl && String(initialDataUrl).startsWith('data:image/')) {
      const img = new Image();
      img.onload = () => { ctx.drawImage(img, 0, 0, canvas.width, canvas.height); hasInk = true; };
      img.src = initialDataUrl;
    }

    function getPt(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.onpointerdown = (e) => {
      e.preventDefault();
      isDown = true;
      const pt = getPt(e);
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      hasInk = true;
    };
    canvas.onpointermove = (e) => {
      if (!isDown) return;
      e.preventDefault();
      const pt = getPt(e);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    };
    const finishStroke = () => {
      if (!isDown) return;
      isDown = false;
      if (hasInk && typeof onChange === 'function') {
        try { onChange(canvas.toDataURL('image/png')); } catch (err) { /* ignore */ }
      }
    };
    canvas.onpointerup = finishStroke;
    canvas.onpointerleave = finishStroke;

    container.querySelector('.mpro-sig-clear').onclick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasInk = false;
      if (typeof onChange === 'function') onChange('');
    };
  }

  /* ---------------- 3. Pre-Intake Functional QA Checklist ---------------- */
  function renderPreIntakeChecklistHtml(category, currentMap) {
    const items = (typeof getChecklistTemplateForCategory === 'function')
      ? getChecklistTemplateForCategory(category)
      : [];
    const map = (currentMap && typeof currentMap === 'object') ? currentMap : {};

    return `
      <div class="mpro-qa-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
          <div>
            <b style="font-size:12.5px;color:var(--ink);display:inline-flex;align-items:center;gap:5px;">${getSvgIcon('shieldCheck', 15)} قائمة الفحص الوظيفي المسبق (${escapeHtml(category || 'جهاز')})</b>
            <div style="font-size:11px;color:var(--ink-secondary);">لحماية المركز من نزاعات التسليم — حدد حالة كل وظيفة بنقرة واحدة</div>
          </div>
          <div style="display:flex;gap:5px;">
            <button type="button" class="btn btn-xs btn-ghost mpro-qa-all-pass" style="border:1px solid #86efac;color:#047857;">الكل سليم ✓</button>
            <button type="button" class="btn btn-xs btn-ghost mpro-qa-all-na" style="border:1px solid var(--line);color:var(--ink-secondary);">فاصل باور (تعذر الفحص)</button>
          </div>
        </div>
        <div class="mpro-qa-grid">
          ${items.map(it => {
            const st = map[it.id] || '';
            return `
              <div class="mpro-qa-row" data-qa-id="${escapeHtml(it.id)}">
                <span class="mpro-qa-lbl">${escapeHtml(it.label)}</span>
                <div class="mpro-qa-btns">
                  <button type="button" class="mpro-qa-btn ${st === 'pass' ? 'sel-pass' : ''}" data-qa-val="pass" title="سليم">✓</button>
                  <button type="button" class="mpro-qa-btn ${st === 'fail' ? 'sel-fail' : ''}" data-qa-val="fail" title="تالف / لا يعمل">✗</button>
                  <button type="button" class="mpro-qa-btn ${st === 'na' ? 'sel-na' : ''}" data-qa-val="na" title="تعذر الفحص (مغلق/فاصل)">?</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function bindPreIntakeChecklist(rootEl, checklistTarget, onChanged) {
    if (!rootEl || !checklistTarget) return;
    const syncRow = (row, val) => {
      const id = row.dataset.qaId;
      if (val) checklistTarget[id] = val;
      else delete checklistTarget[id];
      row.querySelectorAll('.mpro-qa-btn').forEach(b => {
        b.classList.remove('sel-pass', 'sel-fail', 'sel-na');
        if (b.dataset.qaVal === val) b.classList.add('sel-' + val);
      });
    };
    rootEl.querySelectorAll('.mpro-qa-row').forEach(row => {
      row.querySelectorAll('.mpro-qa-btn').forEach(btn => {
        btn.onclick = () => {
          const cur = checklistTarget[row.dataset.qaId] || '';
          const next = cur === btn.dataset.qaVal ? '' : btn.dataset.qaVal;
          syncRow(row, next);
          if (typeof onChanged === 'function') onChanged(checklistTarget);
        };
      });
    });
    const allPass = rootEl.querySelector('.mpro-qa-all-pass');
    if (allPass) allPass.onclick = () => {
      rootEl.querySelectorAll('.mpro-qa-row').forEach(r => syncRow(r, 'pass'));
      if (typeof onChanged === 'function') onChanged(checklistTarget);
    };
    const allNa = rootEl.querySelector('.mpro-qa-all-na');
    if (allNa) allNa.onclick = () => {
      rootEl.querySelectorAll('.mpro-qa-row').forEach(r => syncRow(r, 'na'));
      if (typeof onChanged === 'function') onChanged(checklistTarget);
    };
  }

  /* ---------------- 4. Mandatory Post-Repair QC Gate Modal ---------------- */
  function openPostRepairQcModal(receipt, onPassed, onCancel) {
    if (!receipt) return;
    const prev = document.getElementById('postRepairQcModal');
    if (prev) prev.remove();

    const items = (typeof POST_REPAIR_QC_ITEMS !== 'undefined') ? POST_REPAIR_QC_ITEMS : [];
    const existing = (receipt.qcReport && receipt.qcReport.items) || {};

    const overlay = document.createElement('div');
    overlay.id = 'postRepairQcModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12600';

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:520px;padding:20px;border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;font-size:15.5px;font-weight:900;color:#047857;display:flex;align-items:center;gap:6px;">
              ${getSvgIcon('shieldCheck', 18)} بوابة فحص الجودة قبل الإغلاق (Post-Repair QC)
            </h3>
            <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">
              إيصال <b class="mono">#${escapeHtml(receipt.receiptNumber || receipt.id)}</b> — تأكد من اجتياز الجهاز كافة اختبارات الجودة قبل تحويله إلى «مكتمل»
            </div>
          </div>
          <button type="button" class="btn btn-ghost btn-xs" id="closeQcGateBtn">&times;</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;" id="qcGateItemsList">
          ${items.map(it => `
            <label style="display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--paper2);cursor:pointer;margin:0;font-size:12.5px;font-weight:700;">
              <input type="checkbox" class="qc-gate-chk" value="${escapeHtml(it.id)}" ${existing[it.id] !== false ? 'checked' : ''} style="width:17px;height:17px;margin:0;">
              <span>${escapeHtml(it.label)}</span>
            </label>
          `).join('')}
        </div>

        <div class="field" style="margin-bottom:14px;">
          <label style="font-size:11.5px;font-weight:700;">ملاحظة فحص الجودة / رقم الرف للجاهز (اختياري)</label>
          <div style="display:grid;grid-template-columns:1.5fr 1fr;gap:8px;">
            <input type="text" id="qcGateNote" value="${escapeHtml((receipt.qcReport && receipt.qcReport.note) || '')}" placeholder="مثال: تم اختبار الحرارة 20 دقيقة والصوت ممتاز">
            <input type="text" id="qcGateBin" value="${escapeHtml(receipt.binLocation || '')}" placeholder="رف الجاهز (مثلاً: R-04)">
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding-top:12px;gap:8px;">
          <button type="button" class="btn btn-ghost btn-sm" id="cancelQcGateBtn">إلغاء</button>
          <button type="button" class="btn btn-green btn-sm" id="confirmQcGateBtn" style="font-weight:800;padding:8px 16px;">
            ${getSvgIcon('check', 14)} اعتماد اجتياز الجودة وتحويل لـ «مكتمل»
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    const closeAndCancel = () => {
      overlay.remove();
      if (typeof onCancel === 'function') onCancel();
    };
    overlay.querySelector('#closeQcGateBtn').onclick = closeAndCancel;
    overlay.querySelector('#cancelQcGateBtn').onclick = closeAndCancel;

    overlay.querySelector('#confirmQcGateBtn').onclick = () => {
      const checkedMap = {};
      let checkedCount = 0;
      overlay.querySelectorAll('.qc-gate-chk').forEach(cb => {
        checkedMap[cb.value] = cb.checked;
        if (cb.checked) checkedCount++;
      });
      if (checkedCount < items.length) {
        showToast('يرجى مراجعة وتأكيد جميع بنود فحص الجودة قبل إغلاق الصيانة', 'warning');
        return;
      }
      const note = (overlay.querySelector('#qcGateNote')?.value || '').trim();
      const bin = (overlay.querySelector('#qcGateBin')?.value || '').trim();
      if (bin) receipt.binLocation = bin;
      receipt.qcReport = {
        passed: true,
        checkedBy: _curUserName(),
        checkedAt: new Date().toISOString(),
        items: checkedMap,
        note
      };
      if (typeof appendChatterEvent === 'function') {
        appendChatterEvent(receipt, {
          cat: 'comm',
          author: _curUserName(),
          text: `اجتاز الجهاز فحص الجودة الإلزامي (Post-Repair QC)${bin ? ' — نُقل إلى الرف: ' + bin : ''}${note ? ' (' + note + ')' : ''}`
        });
      }
      overlay.remove();
      if (typeof onPassed === 'function') onPassed(receipt.qcReport);
    };
  }

  /* ---------------- 5. Secure Delivery Protocol + Auto-Wipe Password ---------------- */
  function wipeReceiptCredentialsOnDelivery(receipt) {
    if (!receipt) return false;
    let wiped = false;
    if (receipt.password) { receipt.password = ''; wiped = true; }
    if (receipt.device && (receipt.device.password || receipt.device.lockPattern)) {
      receipt.device.password = '';
      receipt.device.lockPattern = '';
      wiped = true;
    }
    if (Array.isArray(receipt.devices)) {
      receipt.devices.forEach(d => {
        if (d && (d.password || d.lockPattern)) {
          d.password = '';
          d.lockPattern = '';
          wiped = true;
        }
      });
    }
    if (wiped) {
      if (typeof appendChatterEvent === 'function') {
        appendChatterEvent(receipt, {
          cat: 'comm',
          author: 'النظام (الخصوصية)',
          text: 'تم مسح كلمة مرور الجهاز والنمط تلقائياً فور التسليم حمايةً لخصوصية العميل.'
        });
      }
      if (typeof recordAuditLog === 'function') {
        try {
          recordAuditLog('مسح كلمة سر العميل تلقائياً', 'صيانة', `تم مسح بيانات القفل تلقائياً عند تسليم الإيصال #${receipt.receiptNumber || receipt.id}`, receipt.id);
        } catch (e) { /* ignore */ }
      }
    }
    return wiped;
  }

  function anchorWarrantyFromDelivery(receipt) {
    if (!receipt) return;
    const months = Number(receipt.warrantyMonths || 0);
    const deliveredIso = _todayIso();
    receipt.deliveredAt = new Date().toISOString();
    if (months > 0 && typeof computeWarrantyEndDate === 'function') {
      receipt.warrantyEnd = computeWarrantyEndDate(deliveredIso, months);
      receipt.WarrantyEnd = receipt.warrantyEnd;
    }
  }

  function openSecureDeliveryProtocolModal(receipt, onConfirmed) {
    if (!receipt) return;
    const prev = document.getElementById('secureDeliveryModal');
    if (prev) prev.remove();

    const cName = (typeof extractCustomerName === 'function') ? extractCustomerName(receipt) : ((receipt.customer && receipt.customer.name) || 'عميل');
    const cPhone = (typeof extractCustomerPhone === 'function') ? extractCustomerPhone(receipt) : ((receipt.customer && receipt.customer.phone) || '');
    const accRaw = (receipt.device && receipt.device.accessories) || '';
    const accItems = accRaw
      .split(/[،,+]/)
      .map(s => s.trim())
      .filter(s => s && s !== 'بدون' && s !== 'بدون ملحقات');
    const otpCode = String(Math.floor(1000 + Math.random() * 9000));
    let deliverySig = receipt.deliverySignature || '';

    const overlay = document.createElement('div');
    overlay.id = 'secureDeliveryModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12700';

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:560px;padding:20px;border-radius:14px;max-height:92vh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;font-size:15.5px;font-weight:900;color:var(--primary);display:flex;align-items:center;gap:6px;">
              ${getSvgIcon('shieldCheck', 18)} بروتوكول التسليم الآمن وحماية الخصوصية
            </h3>
            <div style="font-size:11.5px;color:var(--ink-secondary);margin-top:2px;">
              إيصال <b class="mono">#${escapeHtml(receipt.receiptNumber || receipt.id)}</b> • العميل: <b>${escapeHtml(cName)}</b>
            </div>
          </div>
          <button type="button" class="btn btn-ghost btn-xs" id="closeSecDelBtn">&times;</button>
        </div>

        <div class="field" style="margin-bottom:10px;">
          <label style="font-weight:800;font-size:12px;">هوية المستلم *</label>
          <select id="secDelRecipientType" style="font-weight:700;">
            <option value="customer_receipt">العميل نفسه (بموجب الإيصال الورقي)</option>
            <option value="customer_otp">العميل نفسه (بدون إيصال — عبر كود تحقق واتساب OTP)</option>
            <option value="authorized">مستلم مفوّض نيابةً عن العميل (تسجيل الاسم والهوية)</option>
          </select>
        </div>

        <div id="secDelOtpBox" style="display:none;background:#f0fdf4;border:1px solid #86efac;border-radius:8px;padding:10px 12px;margin-bottom:10px;font-size:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span>كود التحقق للاستلام: <b class="mono" style="font-size:15px;color:#047857;">${otpCode}</b></span>
            ${cPhone ? `<button type="button" class="btn btn-whatsapp btn-xs" id="secDelSendOtpBtn">إرسال الكود واتساب للعميل</button>` : ''}
          </div>
          <input type="text" id="secDelOtpVerifyInp" class="mono" placeholder="أدخل الكود الذي أملاه العميل للتأكيد" style="margin-top:6px;">
        </div>

        <div id="secDelAuthBox" style="display:none;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          <div class="field" style="margin:0;"><label style="font-size:11.5px;">اسم المستلم المفوّض *</label><input type="text" id="secDelAuthName" placeholder="الاسم ثلاثي"></div>
          <div class="field" style="margin:0;"><label style="font-size:11.5px;">رقم الهوية / البطاقة *</label><input type="text" id="secDelAuthId" class="mono" placeholder="الرقم القومي أو الهاتف"></div>
        </div>

        ${accItems.length > 0 ? `
          <div style="background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.35);border-radius:8px;padding:10px 12px;margin-bottom:10px;">
            <div style="font-size:12px;font-weight:800;color:var(--amber-text);margin-bottom:6px;">مراجعة إرجاع الملحقات المستلمة مع الجهاز (${accItems.length}):</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${accItems.map(a => `
                <label style="display:inline-flex;align-items:center;gap:5px;background:var(--paper2);border:1px solid var(--line);border-radius:6px;padding:4px 8px;font-size:11.5px;font-weight:700;cursor:pointer;margin:0;">
                  <input type="checkbox" class="sec-del-acc-chk" value="${escapeHtml(a)}" checked style="width:14px;height:14px;margin:0;">
                  <span>${escapeHtml(a)}</span>
                </label>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div id="secDelSigSlot" style="margin-bottom:10px;"></div>

        <div style="background:rgba(5,150,105,0.06);border:1px solid rgba(5,150,105,0.25);border-radius:8px;padding:8px 12px;margin-bottom:14px;font-size:11.5px;color:#065f46;line-height:1.5;">
          <b>حماية الخصوصية والضمان:</b> سيتم تلقائياً <b>مسح كلمة المرور ورسم النمط</b> من السجل فور التسليم، وتثبيت بداية فترة الضمان (${Number(receipt.warrantyMonths || 0) > 0 ? receipt.warrantyMonths + ' شهور' : 'بدون ضمان'}) من تاريخ اليوم (<span class="mono">${_todayIso()}</span>).
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--line);padding-top:12px;">
          <button type="button" class="btn btn-ghost btn-sm" id="cancelSecDelBtn">إلغاء</button>
          <button type="button" class="btn btn-primary btn-sm" id="confirmSecDelBtn" style="font-weight:800;padding:8px 18px;">
            ${getSvgIcon('check', 14)} تأكيد التسليم الآمن
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    mountSignaturePad(overlay.querySelector('#secDelSigSlot'), deliverySig, (url) => { deliverySig = url; }, {
      label: 'توقيع العميل/المستلم بالاستلام النهائي (اختياري)',
      height: 95
    });

    const typeSel = overlay.querySelector('#secDelRecipientType');
    const otpBox = overlay.querySelector('#secDelOtpBox');
    const authBox = overlay.querySelector('#secDelAuthBox');
    typeSel.onchange = () => {
      otpBox.style.display = typeSel.value === 'customer_otp' ? 'block' : 'none';
      authBox.style.display = typeSel.value === 'authorized' ? 'grid' : 'none';
    };

    const sendOtpBtn = overlay.querySelector('#secDelSendOtpBtn');
    if (sendOtpBtn) {
      sendOtpBtn.onclick = () => {
        const msg = `مرحباً ${cName}، كود التحقق لاستلام جهازكم (إيصال #${receipt.receiptNumber}) من ${(state.settings && state.settings.shopName) || 'المركز'} هو: *${otpCode}*`;
        if (typeof openWhatsappChat === 'function') {
          openWhatsappChat(cPhone, msg, { receiptId: receipt.id, receiptNumber: receipt.receiptNumber, key: 'delivery_otp', label: 'كود استلام OTP' });
        }
      };
    }

    overlay.querySelector('#closeSecDelBtn').onclick = () => overlay.remove();
    overlay.querySelector('#cancelSecDelBtn').onclick = () => overlay.remove();

    overlay.querySelector('#confirmSecDelBtn').onclick = () => {
      const rType = typeSel.value;
      if (rType === 'customer_otp') {
        const entered = String(overlay.querySelector('#secDelOtpVerifyInp')?.value || '').trim();
        if (entered !== otpCode) {
          showToast('كود التحقق غير مطابق — تأكد من الرقم مع العميل', 'error');
          return;
        }
      }
      let authName = cName;
      let authId = '';
      if (rType === 'authorized') {
        authName = (overlay.querySelector('#secDelAuthName')?.value || '').trim();
        authId = (overlay.querySelector('#secDelAuthId')?.value || '').trim();
        if (!authName || !authId) {
          showToast('يرجى إدخال اسم ورقم هوية المستلم المفوّض', 'warning');
          return;
        }
      }
      const checkedAcc = Array.from(overlay.querySelectorAll('.sec-del-acc-chk')).filter(c => c.checked).map(c => c.value);

      receipt.deliveryRecipient = {
        type: rType,
        name: authName,
        idNumber: authId,
        verifiedAt: new Date().toISOString(),
        by: _curUserName()
      };
      receipt.deliveryAccessoriesChecked = checkedAcc;
      if (deliverySig) receipt.deliverySignature = deliverySig;

      wipeReceiptCredentialsOnDelivery(receipt);
      anchorWarrantyFromDelivery(receipt);

      if (typeof appendChatterEvent === 'function') {
        appendChatterEvent(receipt, {
          cat: 'comm',
          author: _curUserName(),
          text: `تم التسليم الآمن إلى: ${authName}${authId ? ' (هوية: ' + authId + ')' : ''}${checkedAcc.length ? ' — ملحقات مُسلّمة: ' + checkedAcc.join('، ') : ''}`
        });
      }

      overlay.remove();
      if (typeof onConfirmed === 'function') onConfirmed(receipt);
    };
  }

  /* ---------------- 6. Multi-Tech Handoff Modal ---------------- */
  function openTechHandoffModal(receipt, onSaved) {
    if (!receipt) return;
    const prev = document.getElementById('techHandoffModal');
    if (prev) prev.remove();

    const techs = Array.isArray(state.technicians) ? state.technicians : [];
    const overlay = document.createElement('div');
    overlay.id = 'techHandoffModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12600';

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:480px;padding:20px;border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15.5px;font-weight:900;display:flex;align-items:center;gap:6px;">
            ${getSvgIcon('users', 17)} تحويل المهمة لفني / تخصص آخر (Handoff)
          </h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeHandoffBtn">&times;</button>
        </div>

        <div style="font-size:12px;background:var(--paper2);border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin-bottom:12px;">
          إيصال <b class="mono">#${escapeHtml(receipt.receiptNumber || receipt.id)}</b> • الفني الحالي: <b>${escapeHtml(receipt.technician || 'غير محدد')}</b>
        </div>

        <div class="grid2" style="gap:10px;">
          <div class="field">
            <label>الفني المستلم *</label>
            <select id="hoToTech">
              <option value="">-- اختر فني --</option>
              ${techs.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>مرحلة / تخصص التحويل</label>
            <select id="hoStage">
              <option value="صيانة بوردة / ميكروسولدرنج">صيانة بوردة / ميكروسولدرنج</option>
              <option value="سوفتوير / بايوس / داتا">سوفتوير / بايوس / داتا</option>
              <option value="تغيير شاشة / قطع وتقفيل">تغيير شاشة / قطع وتقفيل</option>
              <option value="فحص جودة نهائي QC">فحص جودة نهائي QC</option>
            </select>
          </div>
        </div>
        <div class="grid2" style="gap:10px;">
          <div class="field">
            <label>نسبة تقسيم العمولة للفني المستلم (%)</label>
            <input type="number" id="hoSplitPct" min="0" max="100" value="50" class="mono">
          </div>
          <div class="field">
            <label>ملاحظة التسليم للفني</label>
            <input type="text" id="hoNote" placeholder="مثال: تم تنظيف السوائل، باقي تغيير آي سي شحن">
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;border-top:1px solid var(--line);padding-top:10px;">
          <button type="button" class="btn btn-ghost btn-sm" id="cancelHandoffBtn">إلغاء</button>
          <button type="button" class="btn btn-primary btn-sm" id="saveHandoffBtn" style="font-weight:800;">تأكيد التحويل</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#closeHandoffBtn').onclick = () => overlay.remove();
    overlay.querySelector('#cancelHandoffBtn').onclick = () => overlay.remove();
    overlay.querySelector('#saveHandoffBtn').onclick = async () => {
      const toTech = overlay.querySelector('#hoToTech').value.trim();
      if (!toTech) { showToast('اختر الفني المستلم أولاً', 'warning'); return; }
      const stage = overlay.querySelector('#hoStage').value;
      const splitPct = Math.max(0, Math.min(100, Number(overlay.querySelector('#hoSplitPct').value) || 0));
      const note = overlay.querySelector('#hoNote').value.trim();
      const fromTech = receipt.technician || 'الاستقبال';
      if (!Array.isArray(receipt.techHandoffs)) receipt.techHandoffs = [];
      receipt.techHandoffs.push({
        id: 'ho_' + Date.now(),
        fromTech,
        toTech,
        stage,
        commissionSplitPct: splitPct,
        note,
        at: new Date().toISOString(),
        by: _curUserName()
      });
      receipt.technician = toTech;
      if (receipt.device) receipt.device.technician = toTech;
      if (typeof appendChatterEvent === 'function') {
        appendChatterEvent(receipt, {
          cat: 'comm',
          author: _curUserName(),
          text: `تحويل مهمة: من (${fromTech}) ← إلى (${toTech}) [${stage}] (حصة عمولة: ${splitPct}%)${note ? ' — ' + note : ''}`
        });
      }
      receipt.updatedAt = new Date().toISOString();
      receipt.updatedBy = _curUserName();
      await saveReceiptRemote(receipt);
      overlay.remove();
      showToast(`تم تحويل الجهاز إلى ${toTech} بنجاح`, 'success');
      if (typeof onSaved === 'function') onSaved(receipt);
    };
  }

  /* ---------------- 7. Outsourced Repair Modal ---------------- */
  function openOutsourceRepairModal(receipt, onSaved) {
    if (!receipt) return;
    const prev = document.getElementById('outsourceModal');
    if (prev) prev.remove();

    const cur = receipt.outsource || {};
    const suppliers = Array.isArray(state.suppliers) ? state.suppliers : [];
    const overlay = document.createElement('div');
    overlay.id = 'outsourceModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12600';

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:520px;padding:20px;border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15.5px;font-weight:900;color:#b45309;display:flex;align-items:center;gap:6px;">
            ${getSvgIcon('truck', 17)} إدارة الصيانة لدى ورشة خارجية (Outsourced)
          </h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeOutBtn">&times;</button>
        </div>

        <div class="grid2" style="gap:10px;">
          <div class="field">
            <label>الورشة / الوكيل الخارجي *</label>
            <input type="text" id="outVendorName" list="outVendorDatalist" value="${escapeHtml(cur.vendorName || '')}" placeholder="مثال: مركز ليزر باغة / ورشة BGA">
            <datalist id="outVendorDatalist">
              ${suppliers.map(s => `<option value="${escapeHtml(s.Name || s.name || '')}">`).join('')}
            </datalist>
          </div>
          <div class="field">
            <label>هاتف الورشة الخارجية</label>
            <input type="text" id="outVendorPhone" class="mono" value="${escapeHtml(cur.vendorPhone || '')}" placeholder="01xxxxxxxxx">
          </div>
        </div>
        <div class="grid3" style="gap:8px;">
          <div class="field"><label>تاريخ الإرسال</label><input type="date" id="outSentDate" value="${escapeHtml(cur.sentDate || _todayIso())}"></div>
          <div class="field"><label>العودة المتوقعة</label><input type="date" id="outExpDate" value="${escapeHtml(cur.expectedReturnDate || '')}"></div>
          <div class="field"><label>تاريخ العودة الفعلي</label><input type="date" id="outRetDate" value="${escapeHtml(cur.returnedDate || '')}"></div>
        </div>
        <div class="grid2" style="gap:10px;">
          <div class="field"><label>تكلفة الورشة الخارجية (ج.م)</label><input type="number" id="outCost" min="0" step="any" class="mono font-bold" value="${Number(cur.outsourceCost || 0)}"></div>
          <div class="field"><label>رقم إيصال الورشة الخارجية</label><input type="text" id="outTicketNo" class="mono" value="${escapeHtml(cur.vendorTicketNo || '')}" placeholder="رقم مرجعي إن وجد"></div>
        </div>
        <div class="field">
          <label>تفاصيل العمل المطلوب بالورشة الخارجية</label>
          <input type="text" id="outNotes" value="${escapeHtml(cur.notes || '')}" placeholder="مثال: تغيير باغة ليزر / شبلنة CPU / استرجاع داتا">
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;margin-bottom:10px;cursor:pointer;">
          <input type="checkbox" id="outSetStatusChk" ${!cur.returnedDate ? 'checked' : ''} style="width:15px;height:15px;margin:0;">
          <span>تحديث حالة الإيصال تلقائياً إلى «لدى ورشة خارجية»</span>
        </label>

        <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--line);padding-top:12px;">
          <button type="button" class="btn btn-ghost btn-sm" id="cancelOutBtn">إلغاء</button>
          <button type="button" class="btn btn-amber btn-sm" id="saveOutBtn" style="font-weight:800;">حفظ بيانات الورشة الخارجية</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    overlay.querySelector('#outVendorName').onchange = (e) => {
      const m = suppliers.find(s => String(s.Name || s.name || '').trim() === e.target.value.trim());
      if (m && (m.Phone || m.phone)) {
        overlay.querySelector('#outVendorPhone').value = m.Phone || m.phone;
      }
    };
    overlay.querySelector('#closeOutBtn').onclick = () => overlay.remove();
    overlay.querySelector('#cancelOutBtn').onclick = () => overlay.remove();
    overlay.querySelector('#saveOutBtn').onclick = async () => {
      const vendorName = overlay.querySelector('#outVendorName').value.trim();
      if (!vendorName) { showToast('أدخل اسم الورشة الخارجية أولاً', 'warning'); return; }
      const outsourceCost = Math.max(0, Number(overlay.querySelector('#outCost').value) || 0);
      const returnedDate = overlay.querySelector('#outRetDate').value;
      receipt.outsource = {
        vendorName,
        vendorPhone: overlay.querySelector('#outVendorPhone').value.trim(),
        sentDate: overlay.querySelector('#outSentDate').value || _todayIso(),
        expectedReturnDate: overlay.querySelector('#outExpDate').value,
        returnedDate,
        outsourceCost,
        vendorTicketNo: overlay.querySelector('#outTicketNo').value.trim(),
        notes: overlay.querySelector('#outNotes').value.trim(),
        settled: Boolean(cur.settled)
      };
      if (overlay.querySelector('#outSetStatusChk').checked && !returnedDate) {
        receipt.status = 'لدى ورشة خارجية';
        receipt.team = 'outsourced';
        if (typeof recordReceiptStageTransition === 'function') {
          recordReceiptStageTransition(receipt, 'لدى ورشة خارجية', _curUserName());
        }
      }
      if (typeof appendChatterEvent === 'function') {
        appendChatterEvent(receipt, {
          cat: 'comm',
          author: _curUserName(),
          text: `ورشة خارجية: ${vendorName} — التكلفة: ${outsourceCost.toLocaleString()} ج.م${returnedDate ? ' (عاد في ' + returnedDate + ')' : ''}`
        });
      }
      receipt.updatedAt = new Date().toISOString();
      receipt.updatedBy = _curUserName();
      await saveReceiptRemote(receipt);
      overlay.remove();
      showToast('تم حفظ بيانات الورشة الخارجية بنجاح', 'success');
      if (typeof onSaved === 'function') onSaved(receipt);
    };
  }

  /* ---------------- 8. Safe Part Remove vs DOA/RMA Modal ---------------- */
  function openPartRemoveOrRmaModal(part, receipt, onDecision) {
    const prev = document.getElementById('partRmaDecisionModal');
    if (prev) prev.remove();

    const suppliers = Array.isArray(state.suppliers) ? state.suppliers : [];
    const overlay = document.createElement('div');
    overlay.id = 'partRmaDecisionModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12700';

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:480px;padding:20px;border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;font-weight:900;color:var(--ink);">إزالة قطعة غيار: ${escapeHtml(part.name || 'قطعة')}</h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeRmaDecBtn">&times;</button>
        </div>
        <p style="font-size:12px;color:var(--ink-secondary);margin:0 0 12px 0;line-height:1.6;">
          حدد حالة القطعة قبل إزالتها من الإيصال — لن تعود القطع التالفة (DOA) للرصيد الصالح للبيع بالخطأ!
        </p>

        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
          <label style="border:1.5px solid #86efac;background:#f0fdf4;border-radius:8px;padding:10px;cursor:pointer;display:flex;gap:8px;align-items:flex-start;margin:0;">
            <input type="radio" name="partRemoveDest" value="restock" checked style="margin-top:3px;width:auto;">
            <div>
              <b style="color:#047857;font-size:12.5px;">إعادة للمخزن (القطعة سليمة ولم تُتلف)</b>
              <div style="font-size:11px;color:#065f46;">تُضاف الكمية (+${Number(part.qty || 1)}) مرة أخرى لرصيد المخزن المتاح.</div>
            </div>
          </label>
          <label style="border:1.5px solid #fca5a5;background:#fef2f2;border-radius:8px;padding:10px;cursor:pointer;display:flex;gap:8px;align-items:flex-start;margin:0;">
            <input type="radio" name="partRemoveDest" value="rma" style="margin-top:3px;width:auto;">
            <div>
              <b style="color:#b91c1c;font-size:12.5px;">تحويل لصندوق التالف / مرتجع مورد (DOA / RMA)</b>
              <div style="font-size:11px;color:#991b1b;">لا تعود للمخزن السليم — تُسجَّل في قائمة مرتجعات الموردين للمطالبة بالاستبدال.</div>
            </div>
          </label>
        </div>

        <div id="rmaDetailsFields" style="display:none;background:var(--paper2);border:1px solid var(--line);border-radius:8px;padding:10px;margin-bottom:12px;">
          <div class="grid2" style="gap:8px;">
            <div class="field" style="margin:0;">
              <label style="font-size:11px;">اسم المورد / التاجر</label>
              <input type="text" id="rmaSupInp" list="rmaSupList" placeholder="اسم تاجر القطعة">
              <datalist id="rmaSupList">${suppliers.map(s => `<option value="${escapeHtml(s.Name || s.name || '')}">`).join('')}</datalist>
            </div>
            <div class="field" style="margin:0;">
              <label style="font-size:11px;">مهلة الاستبدال (أيام)</label>
              <input type="number" id="rmaDaysInp" value="14" min="1" class="mono">
            </div>
          </div>
          <div class="field" style="margin:8px 0 0 0;">
            <label style="font-size:11px;">سبب التلف / العيب (DOA)</label>
            <input type="text" id="rmaReasonInp" placeholder="مثال: خطوط بالشاشة / تاتش لا يستجيب عند التجربة">
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--line);padding-top:10px;">
          <button type="button" class="btn btn-ghost btn-sm" id="cancelRmaDecBtn">إلغاء</button>
          <button type="button" class="btn btn-primary btn-sm" id="confirmRmaDecBtn" style="font-weight:800;">تأكيد الإزالة</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const rmaBox = overlay.querySelector('#rmaDetailsFields');
    overlay.querySelectorAll('input[name="partRemoveDest"]').forEach(r => {
      r.onchange = () => { rmaBox.style.display = r.value === 'rma' && r.checked ? 'block' : 'none'; };
    });
    overlay.querySelector('#closeRmaDecBtn').onclick = () => overlay.remove();
    overlay.querySelector('#cancelRmaDecBtn').onclick = () => overlay.remove();
    overlay.querySelector('#confirmRmaDecBtn').onclick = () => {
      const dest = overlay.querySelector('input[name="partRemoveDest"]:checked')?.value || 'restock';
      if (dest === 'rma') {
        const sup = (overlay.querySelector('#rmaSupInp')?.value || '').trim() || 'غير محدد';
        const days = Math.max(1, Number(overlay.querySelector('#rmaDaysInp')?.value) || 14);
        const reason = (overlay.querySelector('#rmaReasonInp')?.value || '').trim() || 'عيب تجربة (DOA)';
        const expDate = new Date();
        expDate.setDate(expDate.getDate() + days);
        if (!Array.isArray(state.rmaParts)) state.rmaParts = [];
        state.rmaParts.unshift({
          id: 'rma_' + Date.now(),
          itemId: part.itemId || '',
          name: part.name || 'قطعة غيار',
          partSerial: part.partSerial || '',
          qty: Number(part.qty || 1),
          costPrice: Number(part.costPrice || part.purchasePrice || 0),
          supplier: sup,
          reason,
          receiptNumber: receipt ? (receipt.receiptNumber || receipt.id) : '',
          date: _todayIso(),
          deadlineDate: expDate.toISOString().slice(0, 10),
          status: 'معلق للاستبدال',
          by: _curUserName()
        });
        setCache('rma_parts', state.rmaParts);
      }
      overlay.remove();
      if (typeof onDecision === 'function') onDecision(dest);
    };
  }

  /* ---------------- 9. Part Purchase Request / Supplier RFQ Modal ---------------- */
  function openPartRfqModal(part, receipt, onCreated) {
    const prev = document.getElementById('partRfqModal');
    if (prev) prev.remove();

    const suppliers = Array.isArray(state.suppliers) ? state.suppliers : [];
    const overlay = document.createElement('div');
    overlay.id = 'partRfqModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12700';

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:480px;padding:20px;border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;font-weight:900;color:var(--primary);display:flex;align-items:center;gap:6px;">
            ${getSvgIcon('download', 17)} طلب شراء / استعلام مورد لقطعة غيار (RFQ)
          </h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeRfqBtn">&times;</button>
        </div>

        <div class="field">
          <label>القطعة المطلوبة *</label>
          <input type="text" id="rfqPartName" value="${escapeHtml((part && part.name) || '')}" placeholder="مثال: شاشة iPhone 13 Pro أصلية">
        </div>
        <div class="grid2" style="gap:8px;">
          <div class="field">
            <label>الكمية</label>
            <input type="number" id="rfqQty" value="${Number((part && part.qty) || 1)}" min="1" class="mono">
          </div>
          <div class="field">
            <label>المورد المقترح</label>
            <select id="rfqSupplierSel">
              <option value="">-- اختر مورد --</option>
              ${suppliers.map(s => `<option value="${escapeHtml(s.Name || s.name || '')}" data-phone="${escapeHtml(s.Phone || s.phone || '')}">${escapeHtml(s.Name || s.name || '')}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label>ملاحظات للمشتريات / المواصفات</label>
          <input type="text" id="rfqNotes" placeholder="فرز أول / وكالة / موديل الجهاز: ${escapeHtml((receipt && receipt.device && receipt.device.model) || '')}">
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;margin-bottom:12px;cursor:pointer;">
          <input type="checkbox" id="rfqAwaitPartsChk" checked style="width:15px;height:15px;margin:0;">
          <span>تحويل حالة الإيصال إلى «بانتظار قطعة غيار» تلقائياً</span>
        </label>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-top:1px solid var(--line);padding-top:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-whatsapp btn-xs" id="rfqWaSupplierBtn">استعلام واتساب للمورد</button>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-ghost btn-sm" id="cancelRfqBtn">إلغاء</button>
            <button type="button" class="btn btn-primary btn-sm" id="saveRfqBtn" style="font-weight:800;">تسجيل طلب القطعة</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#closeRfqBtn').onclick = () => overlay.remove();
    overlay.querySelector('#cancelRfqBtn').onclick = () => overlay.remove();

    overlay.querySelector('#rfqWaSupplierBtn').onclick = () => {
      const sel = overlay.querySelector('#rfqSupplierSel');
      const opt = sel.options[sel.selectedIndex];
      const phone = opt ? opt.dataset.phone : '';
      const pName = overlay.querySelector('#rfqPartName').value.trim();
      const qty = overlay.querySelector('#rfqQty').value || 1;
      if (!phone) { showToast('اختر مورداً له رقم هاتف أولاً', 'warning'); return; }
      const msg = `السلام عليكم، نرجو إفادتنا بتوافر وسعر قطعة الغيار التالية:\n• الصنف: *${pName}*\n• الكمية: *${qty}*\n• الموديل/مرجع: ${(receipt && receipt.device && receipt.device.model) || ''} (#${(receipt && receipt.receiptNumber) || ''})`;
      if (typeof openWhatsappChat === 'function') openWhatsappChat(phone, msg, { receiptId: 'rfq:' + Date.now(), key: 'rfq', label: 'استعلام مورد قطعة' });
    };

    overlay.querySelector('#saveRfqBtn').onclick = async () => {
      const pName = overlay.querySelector('#rfqPartName').value.trim();
      if (!pName) { showToast('أدخل اسم القطعة المطلوبة', 'warning'); return; }
      const reqObj = {
        id: 'preq_' + Date.now(),
        receiptId: receipt ? (receipt.id || receipt.receiptNumber) : '',
        receiptNumber: receipt ? (receipt.receiptNumber || '') : '',
        device: receipt && receipt.device ? `${receipt.device.brand || ''} ${receipt.device.model || ''}`.trim() : '',
        itemId: (part && part.itemId) || '',
        partName: pName,
        qty: Math.max(1, Number(overlay.querySelector('#rfqQty').value) || 1),
        supplier: overlay.querySelector('#rfqSupplierSel').value || 'غير محدد',
        notes: overlay.querySelector('#rfqNotes').value.trim(),
        status: 'مطلوبة',
        requestedBy: _curUserName(),
        requestedAt: new Date().toISOString()
      };
      if (!Array.isArray(state.partRequests)) state.partRequests = [];
      state.partRequests.unshift(reqObj);
      setCache('part_requests', state.partRequests);

      if (receipt) {
        if (overlay.querySelector('#rfqAwaitPartsChk').checked && receipt.status !== 'بانتظار قطعة غيار') {
          receipt.status = 'بانتظار قطعة غيار';
          if (typeof recordReceiptStageTransition === 'function') recordReceiptStageTransition(receipt, 'بانتظار قطعة غيار', _curUserName());
        }
        if (typeof appendChatterEvent === 'function') {
          appendChatterEvent(receipt, {
            cat: 'comm',
            author: _curUserName(),
            text: `تم تسجيل طلب شراء قطعة غيار: ${pName} (×${reqObj.qty}) — المورد: ${reqObj.supplier}`
          });
        }
        await saveReceiptRemote(receipt);
      }
      overlay.remove();
      showToast('تم تسجيل طلب قطعة الغيار وإدراجه في طابور المشتريات', 'success');
      if (typeof onCreated === 'function') onCreated(reqObj);
    };
  }

  /* ---------------- 10. Odoo 20 Next Activity Scheduler & Quick Popover ---------------- */
  function openActivitySchedulerModal(receipt, onUpdated) {
    if (!receipt) return;
    const prev = document.getElementById('odooActivityModal');
    if (prev) prev.remove();

    const users = (Array.isArray(state.users) ? state.users.map(u => u.Name || u.name).filter(Boolean) : [])
      .concat(Array.isArray(state.technicians) ? state.technicians : []);
    const uniqueUsers = Array.from(new Set(users));
    const roles = ['استقبال', 'فني صيانة', 'مشتريات ومخزن', 'إدارة'];

    const overlay = document.createElement('div');
    overlay.id = 'odooActivityModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12650';

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:460px;padding:20px;border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;font-weight:900;display:flex;align-items:center;gap:6px;">
            ${getSvgIcon('clock', 16)} جدولة نشاط تالٍ (Odoo 20 Next Activity)
          </h3>
          <button type="button" class="btn btn-ghost btn-xs" id="closeActModBtn">&times;</button>
        </div>

        <div class="grid2" style="gap:8px;">
          <div class="field">
            <label>نوع النشاط</label>
            <select id="actTypeSel">
              <option value="call">مكالمة متابعة عميل</option>
              <option value="quote_follow">متابعة موافقة مقايسة</option>
              <option value="parts_check">متابعة وصول قطعة غيار</option>
              <option value="qa_test">اختبار جودة / تجربة نهائية</option>
              <option value="wa">تذكير استلام واتساب</option>
            </select>
          </div>
          <div class="field">
            <label>تاريخ الاستحقاق *</label>
            <input type="date" id="actDueDate" value="${_todayIso()}">
          </div>
        </div>
        <div class="field">
          <label>ملخص الإجراء المطلوب *</label>
          <input type="text" id="actTitleInp" placeholder="مثال: الاتصال بالعميل لتأكيد سعر الشاشة">
        </div>
        <div class="grid2" style="gap:8px;">
          <div class="field">
            <label>إسناد إلى</label>
            <select id="actAssigneeType">
              <option value="user">موظف / فني محدد</option>
              <option value="role">دور وظيفي كامل (Role)</option>
            </select>
          </div>
          <div class="field">
            <label>المسؤول</label>
            <select id="actAssigneeVal">
              ${uniqueUsers.map(u => `<option value="${escapeHtml(u)}" ${u === (receipt.technician || _curUserName()) ? 'selected' : ''}>${escapeHtml(u)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;border-top:1px solid var(--line);padding-top:10px;">
          <button type="button" class="btn btn-ghost btn-sm" id="cancelActModBtn">إلغاء</button>
          <button type="button" class="btn btn-primary btn-sm" id="saveActModBtn" style="font-weight:800;">جدولة النشاط</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const aType = overlay.querySelector('#actAssigneeType');
    const aVal = overlay.querySelector('#actAssigneeVal');
    aType.onchange = () => {
      const list = aType.value === 'role' ? roles : uniqueUsers;
      aVal.innerHTML = list.map(x => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join('');
    };

    overlay.querySelector('#closeActModBtn').onclick = () => overlay.remove();
    overlay.querySelector('#cancelActModBtn').onclick = () => overlay.remove();
    overlay.querySelector('#saveActModBtn').onclick = async () => {
      const title = overlay.querySelector('#actTitleInp').value.trim();
      const dueDate = overlay.querySelector('#actDueDate').value || _todayIso();
      if (!title) { showToast('اكتب ملخص الإجراء المطلوب', 'warning'); return; }
      if (!Array.isArray(receipt.activities)) receipt.activities = [];
      const actObj = {
        id: 'act_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        type: overlay.querySelector('#actTypeSel').value,
        title,
        dueDate,
        assigneeType: aType.value,
        assignee: aVal.value || _curUserName(),
        done: false,
        createdAt: new Date().toISOString(),
        createdBy: _curUserName()
      };
      receipt.activities.push(actObj);
      if (typeof appendChatterEvent === 'function') {
        appendChatterEvent(receipt, {
          cat: 'activity',
          author: _curUserName(),
          text: `نشاط مجدول (${dueDate}): ${title} ← [${actObj.assignee}]`
        });
      }
      await saveReceiptRemote(receipt);
      overlay.remove();
      showToast('تمت جدولة النشاط بنجاح', 'success');
      if (typeof onUpdated === 'function') onUpdated(receipt);
    };
  }

  function openQuickActivityPopover(receipt, onUpdated) {
    if (!receipt) return;
    const prev = document.getElementById('odooQuickActPopModal');
    if (prev) prev.remove();

    const acts = Array.isArray(receipt.activities) ? receipt.activities.filter(a => a && !a.done) : [];
    const overlay = document.createElement('div');
    overlay.id = 'odooQuickActPopModal';
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '12620';

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:440px;padding:18px;border-radius:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:8px;margin-bottom:10px;">
          <b style="font-size:14px;">أنشطة الإيصال #${escapeHtml(receipt.receiptNumber || receipt.id)}</b>
          <button type="button" class="btn btn-ghost btn-xs" id="closeQActBtn">&times;</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">
          ${acts.length === 0 ? '<div style="font-size:12px;color:var(--ink-secondary);text-align:center;padding:14px;">لا توجد أنشطة مفتوحة حالياً.</div>' : acts.map(a => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--paper2);font-size:12px;">
              <div>
                <div style="font-weight:800;">${escapeHtml(a.title)}</div>
                <div style="font-size:11px;color:var(--ink-secondary);">الموعد: <b class="mono">${escapeHtml(a.dueDate)}</b> • المسؤول: <b>${escapeHtml(a.assignee || '-')}</b></div>
              </div>
              <button type="button" class="btn btn-green btn-xs qact-done-btn" data-aid="${escapeHtml(a.id)}">تم ✓</button>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <button type="button" class="btn btn-primary btn-xs" id="qActNewBtn">+ جدولة نشاط جديد</button>
          <button type="button" class="btn btn-ghost btn-xs" id="qActCloseFoot">إغلاق</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#closeQActBtn').onclick = () => overlay.remove();
    overlay.querySelector('#qActCloseFoot').onclick = () => overlay.remove();
    overlay.querySelector('#qActNewBtn').onclick = () => {
      overlay.remove();
      openActivitySchedulerModal(receipt, onUpdated);
    };
    overlay.querySelectorAll('.qact-done-btn').forEach(btn => {
      btn.onclick = async () => {
        const target = (receipt.activities || []).find(x => x.id === btn.dataset.aid);
        if (target) {
          target.done = true;
          target.doneAt = new Date().toISOString();
          target.doneBy = _curUserName();
          if (typeof appendChatterEvent === 'function') {
            appendChatterEvent(receipt, { cat: 'activity', author: _curUserName(), text: `تم إنجاز النشاط: ${target.title}` });
          }
          await saveReceiptRemote(receipt);
          showToast('تم إغلاق النشاط بنجاح', 'success');
          overlay.remove();
          if (typeof onUpdated === 'function') onUpdated(receipt);
        }
      };
    });
  }

  /* ---------------- 11. Live Bench Timer Engine + Topbar Pill ---------------- */
  const BENCH_TIMER_KEY = 'microerp_active_bench_timer';
  let _benchTimerInterval = null;

  function getActiveBenchTimer() {
    try {
      const raw = localStorage.getItem(BENCH_TIMER_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return (parsed && parsed.receiptId && parsed.startMs) ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function formatBenchDuration(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  async function stopBenchTimer(note) {
    const active = getActiveBenchTimer();
    if (!active) return null;
    localStorage.removeItem(BENCH_TIMER_KEY);
    const endMs = Date.now();
    const minutes = Math.max(1, Math.round((endMs - active.startMs) / 60000));
    const rec = (typeof findReceiptByIdOrNum === 'function') ? findReceiptByIdOrNum(active.receiptId, active.receiptNumber) : null;
    const session = {
      id: 'ws_' + endMs,
      tech: active.tech || _curUserName(),
      startAt: new Date(active.startMs).toISOString(),
      endAt: new Date(endMs).toISOString(),
      minutes,
      note: String(note || '')
    };
    if (rec) {
      if (!Array.isArray(rec.workSessions)) rec.workSessions = [];
      rec.workSessions.push(session);
      if (typeof appendChatterEvent === 'function') {
        appendChatterEvent(rec, {
          cat: 'comm',
          author: session.tech,
          text: `جلسة عمل على طاولة الصيانة: ${minutes} دقيقة${session.note ? ' — ' + session.note : ''}`
        });
      }
      await saveReceiptRemote(rec);
    }
    syncBenchTimerTopbarPill();
    showToast(`تم إيقاف مؤقت العمل وحفظ ${minutes} دقيقة للإيصال #${active.receiptNumber || active.receiptId}`, 'success');
    return { session, receipt: rec };
  }

  async function startBenchTimer(receipt) {
    if (!receipt) return;
    const cur = getActiveBenchTimer();
    if (cur && String(cur.receiptId) !== String(receipt.id || receipt.receiptNumber)) {
      await stopBenchTimer('إيقاف تلقائي لبدء جهاز آخر');
    }
    const payload = {
      receiptId: String(receipt.id || receipt.receiptNumber),
      receiptNumber: String(receipt.receiptNumber || receipt.id),
      tech: _curUserName(),
      startMs: Date.now()
    };
    try { localStorage.setItem(BENCH_TIMER_KEY, JSON.stringify(payload)); } catch (e) { /* ignore */ }
    syncBenchTimerTopbarPill();
    showToast(`بدأ مؤقت طاولة الصيانة للإيصال #${payload.receiptNumber}`, 'info', 2200);
  }

  async function toggleBenchTimer(receipt, onChange) {
    const cur = getActiveBenchTimer();
    const targetId = String((receipt && (receipt.id || receipt.receiptNumber)) || '');
    if (cur && String(cur.receiptId) === targetId) {
      await stopBenchTimer();
    } else if (receipt) {
      await startBenchTimer(receipt);
    }
    if (typeof onChange === 'function') onChange();
  }

  function syncBenchTimerTopbarPill() {
    if (typeof document === 'undefined') return;
    const active = getActiveBenchTimer();
    let pill = document.getElementById('mproTopbarBenchTimerPill');

    if (!active) {
      if (pill) pill.remove();
      if (_benchTimerInterval) { clearInterval(_benchTimerInterval); _benchTimerInterval = null; }
      return;
    }

    const topbarEnd = document.querySelector('#unifiedTopbar .utb-end');
    if (!pill) {
      pill = document.createElement('button');
      pill.id = 'mproTopbarBenchTimerPill';
      pill.type = 'button';
      pill.className = 'mpro-timer-pill';
      pill.title = 'مؤقت طاولة الصيانة النشط — انقر لإيقاف وحفظ الجلسة';
      if (topbarEnd) topbarEnd.prepend(pill);
      else if (document.body) document.body.appendChild(pill);
    }

    const refreshText = () => {
      const a = getActiveBenchTimer();
      if (!a) { syncBenchTimerTopbarPill(); return; }
      pill.innerHTML = `<span class="mpro-timer-dot"></span><span class="mono">#${escapeHtml(a.receiptNumber)}</span><b class="mono">${formatBenchDuration(Date.now() - a.startMs)}</b><span>⏸</span>`;
    };
    pill.onclick = () => stopBenchTimer();
    refreshText();

    if (!_benchTimerInterval) {
      _benchTimerInterval = setInterval(refreshText, 1000);
    }
  }

  window.renderPatternLockSvg = renderPatternLockSvg;
  window.mountPatternLockCanvas = mountPatternLockCanvas;
  window.mountSignaturePad = mountSignaturePad;
  window.renderPreIntakeChecklistHtml = renderPreIntakeChecklistHtml;
  window.bindPreIntakeChecklist = bindPreIntakeChecklist;
  window.openPostRepairQcModal = openPostRepairQcModal;
  window.wipeReceiptCredentialsOnDelivery = wipeReceiptCredentialsOnDelivery;
  window.anchorWarrantyFromDelivery = anchorWarrantyFromDelivery;
  window.openSecureDeliveryProtocolModal = openSecureDeliveryProtocolModal;
  window.openTechHandoffModal = openTechHandoffModal;
  window.openOutsourceRepairModal = openOutsourceRepairModal;
  window.openPartRemoveOrRmaModal = openPartRemoveOrRmaModal;
  window.openPartRfqModal = openPartRfqModal;
  window.openActivitySchedulerModal = openActivitySchedulerModal;
  window.openQuickActivityPopover = openQuickActivityPopover;
  window.getActiveBenchTimer = getActiveBenchTimer;
  window.formatBenchDuration = formatBenchDuration;
  window.startBenchTimer = startBenchTimer;
  window.stopBenchTimer = stopBenchTimer;
  window.toggleBenchTimer = toggleBenchTimer;
  window.syncBenchTimerTopbarPill = syncBenchTimerTopbarPill;
})();
