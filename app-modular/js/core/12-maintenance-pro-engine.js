/**
 * microERP Core Maintenance Pro & Odoo 20 Repair/CMMS Engine (12-maintenance-pro-engine.js)
 * Pure, DOM-independent domain engine for:
 * - Pre/Post Functional QA Checklists & Hardware Specs
 * - Tri-Mode Spare Parts (add / remove / recycle) & Under-Warranty Costing
 * - True Workshop Profitability & Automated Technician Commissions
 * - Stage History & CMMS Metrics (MTTR, TAT, Bottlenecks, FTFR, Comeback Rate, MTBF, CSAT)
 * - Smart Min/Max Reordering Engine (Forecasted Stock = Qty - Reserved)
 * - Chatter Field Audit Diffs, Pinned Notes & Scheduled Next Activities
 * - Offline Historical Similar-Case Resolver (for Action-Oriented AI Agent)
 *
 * Compatible with Browser globals and Node.js / Vitest modules.
 */

(function (root, factory) {
  const api = factory();
  if (typeof exports === 'object' && typeof module !== 'undefined') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.MaintenanceProEngine = api;
    Object.assign(root, api);
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  function _round2(n) {
    const v = Number(n || 0);
    if (!Number.isFinite(v)) return 0;
    const sign = v < 0 ? -1 : 1;
    const r = (sign * Math.round((Math.abs(v) + Number.EPSILON) * 100)) / 100;
    return r === 0 ? 0 : r;
  }

  function _toIsoDate(val) {
    if (!val) return '';
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }

  function _toMs(val) {
    if (!val) return NaN;
    const t = new Date(val).getTime();
    return Number.isFinite(t) ? t : NaN;
  }

  function _normText(str) {
    return String(str || '')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآء]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* =========================================================================
     1. Default Catalogs: Repair Teams, QA Checklists, Risk Faults
     ========================================================================= */

  const DEFAULT_REPAIR_TEAMS = [
    { id: 'board_hw', name: 'بوردة وهاردوير', label: 'بوردة وهاردوير', color: '#7c3aed', categories: ['لابتوب', 'كمبيوتر مكتبي'] },
    { id: 'mobile_screens', name: 'موبايل وشاشات', label: 'موبايل وشاشات', color: '#0284c7', categories: ['موبايل', 'تابلت', 'شاشات'] },
    { id: 'software_data', name: 'سوفتوير وبيانات', label: 'سوفتوير وبيانات', color: '#059669', categories: [] },
    { id: 'printers_cctv', name: 'طابعات وشبكات', label: 'طابعات وشبكات', color: '#d97706', categories: ['طابعات', 'كاميرات مراقبة'] },
    { id: 'outsourced', name: 'ورشة خارجية', label: 'ورشة خارجية', color: '#dc2626', categories: [] }
  ];

  const DEFAULT_QA_CHECKLISTS = {
    mobile: [
      { id: 'touch_display', label: 'التاتش والإضاءة والعرض' },
      { id: 'biometrics', label: 'البصمة / Face ID' },
      { id: 'cameras', label: 'الكاميرا الأمامية والخلفية' },
      { id: 'audio_mic', label: 'السماعة والمايك والسبكر' },
      { id: 'network_wifi', label: 'الشبكة والـ Wi-Fi والبلوتوث' },
      { id: 'charging_port', label: 'الشحن ومنفذ الـ USB' },
      { id: 'buttons', label: 'الأزرار الجانبية والهزاز' },
      { id: 'liquid_seal', label: 'مؤشر السوائل / فتح سابق / مسامير' }
    ],
    laptop: [
      { id: 'screen_hinges', label: 'الشاشة والمفصلات (Hinges)' },
      { id: 'keyboard_pad', label: 'الكيبورد والتاتش باد' },
      { id: 'ports', label: 'منافذ USB / HDMI / الشحن' },
      { id: 'audio_cam', label: 'الصوت والمايك والكاميرا' },
      { id: 'wifi_bt', label: 'الـ Wi-Fi والبلوتوث والشبكة' },
      { id: 'thermal_fan', label: 'المروحة والحرارة تحت الضغط' },
      { id: 'battery', label: 'البطارية والشاحن' },
      { id: 'chassis_screws', label: 'الهيكل / فتح سابق / مسامير كاملة' }
    ],
    general: [
      { id: 'power_on', label: 'التشغيل والباور الأساسي' },
      { id: 'body_condition', label: 'حالة الهيكل الخارجي والكسور' },
      { id: 'ports_cables', label: 'المنافذ والمداخل والملحقات' },
      { id: 'stability', label: 'الاستقرار والأداء العام' }
    ]
  };

  const POST_REPAIR_QC_ITEMS = [
    { id: 'fault_resolved', label: 'التأكد من إصلاح العطل الرئيسي بالكامل' },
    { id: 'audio_mic_net', label: 'اختبار الصوت والمايك والشبكة / Wi-Fi' },
    { id: 'charging_power', label: 'اختبار الشحن والثبات الكهربائي والحرارة' },
    { id: 'cameras_touch', label: 'اختبار العرض / التاتش / الكاميرا / الكيبورد' },
    { id: 'assembly_sim', label: 'التقفيل الكامل، المسامير، وإرجاع درج SIM / الملحقات' }
  ];

  function getChecklistTemplateForCategory(category) {
    const c = String(category || '').trim();
    if (c === 'موبايل' || c === 'تابلت') return DEFAULT_QA_CHECKLISTS.mobile;
    if (c === 'لابتوب' || c === 'كمبيوتر مكتبي') return DEFAULT_QA_CHECKLISTS.laptop;
    return DEFAULT_QA_CHECKLISTS.general;
  }

  function inferRepairTeam(deviceOrReceipt, faults, status) {
    let device = deviceOrReceipt;
    let fArg = faults;
    let stArg = status;
    if (deviceOrReceipt && typeof deviceOrReceipt === 'object' && ('device' in deviceOrReceipt || 'faults' in deviceOrReceipt) && faults === undefined) {
      device = deviceOrReceipt.device;
      fArg = deviceOrReceipt.faults;
      stArg = deviceOrReceipt.status;
    }
    if (stArg === 'لدى ورشة خارجية') return 'outsourced';
    const fStr = (Array.isArray(fArg) ? fArg.join(' ') : String(fArg || '')).toLowerCase();
    if (fStr.includes('سوفتوير') || fStr.includes('ويندوز') || fStr.includes('فيروس') || fStr.includes('داتا') || fStr.includes('بايوس')) {
      return 'software_data';
    }
    const cat = String((device && device.category) || '').trim();
    if (cat === 'موبايل' || cat === 'تابلت' || cat === 'شاشات') return 'mobile_screens';
    if (cat === 'طابعات' || cat === 'كاميرات مراقبة') return 'printers_cctv';
    return 'board_hw';
  }

  function isHighRiskIntake(faultsOrReceipt, faultNotes, checklist) {
    let fArg = faultsOrReceipt;
    let nArg = faultNotes;
    let cArg = checklist;
    if (faultsOrReceipt && typeof faultsOrReceipt === 'object' && !Array.isArray(faultsOrReceipt)) {
      fArg = faultsOrReceipt.faults;
      nArg = faultsOrReceipt.faultNotes;
      cArg = (faultsOrReceipt.device && faultsOrReceipt.device.qaChecklist) || faultsOrReceipt.qaChecklist;
    }
    const text = _normText((Array.isArray(fArg) ? fArg.join(' ') : String(fArg || '')) + ' ' + String(nArg || ''));
    const riskyKeywords = ['باور', 'لا يعمل', 'فاصل', 'ماء', 'سوائل', 'ميه', 'سائل', 'شورت', 'مكسور', 'فتح سابق', 'dead', 'liquid', 'water'];
    if (riskyKeywords.some(k => text.includes(_normText(k)))) return true;
    if (cArg && typeof cArg === 'object') {
      if (cArg.liquid_seal === 'fail' || cArg.chassis_screws === 'fail') return true;
    }
    return false;
  }

  function estimateRepairHours(device, faults) {
    const fStr = _normText(Array.isArray(faults) ? faults.join(' ') : String(faults || ''));
    if (fStr.includes('ماء') || fStr.includes('سوائل') || fStr.includes('باور') || fStr.includes('بورد') || fStr.includes('شورت')) return 4;
    if (fStr.includes('شاشه') || fStr.includes('كسر') || fStr.includes('شحن') || fStr.includes('سوكت')) return 2;
    if (fStr.includes('سوفتوير') || fStr.includes('ويندوز') || fStr.includes('بطاريه') || fStr.includes('مروحه')) return 1.5;
    return 2;
  }

  /* =========================================================================
     2. Tri-Mode Parts Math (add / remove / recycle) & Under Warranty Costing
     ========================================================================= */

  function normalizePartLine(part) {
    const p = Object.assign({}, part || {});
    const op = String(p.opType || 'add').toLowerCase();
    p.opType = (op === 'remove' || op === 'recycle') ? op : 'add';
    p.qty = Math.max(1, Number(p.qty || 1));
    p.costPrice = _round2(p.costPrice != null ? p.costPrice : (p.purchasePrice || 0));
    p.purchasePrice = p.costPrice;
    p.sellPrice = p.opType === 'add'
      ? _round2(p.sellPrice != null && p.sellPrice !== '' ? p.sellPrice : p.costPrice)
      : 0;
    p.valuationCost = p.opType === 'recycle' ? _round2(p.valuationCost != null ? p.valuationCost : p.costPrice) : 0;
    p.partSerial = String(p.partSerial || p.sealCode || '').trim();
    p.qualityTier = String(p.qualityTier || 'فرز أول').trim();
    p.removeDisposition = p.opType === 'remove'
      ? String(p.removeDisposition || 'تسليم للعميل')
      : '';
    return p;
  }

  function computeReceiptPartsTotals(partsList, isUnderWarranty) {
    const list = Array.isArray(partsList) ? partsList.map(normalizePartLine) : [];
    let sellTotal = 0;
    let buyCostTotal = 0;
    let recycledValue = 0;
    let addedCount = 0;
    let removedCount = 0;
    let recycledCount = 0;

    list.forEach(p => {
      if (p.opType === 'add') {
        addedCount += p.qty;
        sellTotal += p.sellPrice * p.qty;
        buyCostTotal += p.costPrice * p.qty;
      } else if (p.opType === 'remove') {
        removedCount += p.qty;
      } else if (p.opType === 'recycle') {
        recycledCount += p.qty;
        recycledValue += p.valuationCost * p.qty;
      }
    });

    sellTotal = _round2(sellTotal);
    buyCostTotal = _round2(buyCostTotal);
    recycledValue = _round2(recycledValue);

    return {
      sellTotal: isUnderWarranty ? 0 : sellTotal,
      rawSellTotal: sellTotal,
      buyCostTotal,
      recycledValue,
      addedCount,
      removedCount,
      recycledCount
    };
  }

  /* =========================================================================
     3. True Workshop Profitability Engine (Fixes totalCost - totalParts Bug!)
     ========================================================================= */

  function computeReceiptFinancialBreakdown(rawR) {
    const r = rawR || {};
    const isUnderWarranty = Boolean(r.isUnderWarranty || r.reIntakeReason === 'ضمان / صيانة راجعة' || r.reIntakeReason === 'صيانة تحت ضمان مبيعات المركز');
    const partsTotals = computeReceiptPartsTotals(r.partsList, isUnderWarranty);

    const laborRevenue = isUnderWarranty ? 0 : _round2(r.cost || 0);
    // If partsList exists, use computed parts sell/buy; else fall back to stored fields
    const hasPartsList = Array.isArray(r.partsList) && r.partsList.length > 0;
    const partsRevenue = isUnderWarranty
      ? 0
      : _round2(hasPartsList ? partsTotals.sellTotal : (r.partsCost || 0));
    const partsBuyCost = _round2(hasPartsList
      ? partsTotals.buyCostTotal
      : (r.partsBuyCost != null ? r.partsBuyCost : 0));

    const otherAmount = _round2(r.otherAccountAmount || 0);
    const outsourceCost = _round2((r.outsource && r.outsource.outsourceCost) || r.outsourceCost || 0);
    const techBonus = _round2(r.bonus || 0);

    const grossRevenue = _round2(laborRevenue + partsRevenue);
    const totalCustomerDue = isUnderWarranty ? 0 : _round2(laborRevenue + partsRevenue + otherAmount);
    const warrantyAbsorbedCost = isUnderWarranty ? _round2(partsBuyCost + outsourceCost) : 0;
    const netWorkshopProfit = _round2(grossRevenue - partsBuyCost - outsourceCost - techBonus);
    const grossMarginPct = grossRevenue > 0 ? _round2((netWorkshopProfit / grossRevenue) * 100) : 0;

    return {
      isUnderWarranty,
      laborRevenue,
      partsRevenue,
      partsBuyCost,
      outsourceCost,
      techBonus,
      otherAmount,
      grossRevenue,
      totalCustomerDue,
      warrantyAbsorbedCost,
      recycledValue: partsTotals.recycledValue,
      netWorkshopProfit,
      grossMarginPct
    };
  }

  /* =========================================================================
     4. Stage History & CMMS Analytics (MTTR, TAT, Bottlenecks, FTFR, MTBF, CSAT)
     ========================================================================= */

  function recordReceiptStageTransition(receipt, newStatus, byUser, nowIso) {
    if (!receipt || !newStatus) return receipt;
    const ts = nowIso || new Date().toISOString();
    if (!Array.isArray(receipt.stageHistory)) {
      receipt.stageHistory = [];
      if (receipt.receivedAt || receipt.createdAt || receipt.date) {
        receipt.stageHistory.push({
          status: 'قيد الفحص',
          at: receipt.receivedAt || receipt.createdAt || (String(receipt.date).slice(0, 10) + 'T09:00:00.000Z'),
          by: receipt.createdBy || 'النظام'
        });
      }
    }
    const last = receipt.stageHistory[receipt.stageHistory.length - 1];
    if (!last || last.status !== newStatus) {
      receipt.stageHistory.push({
        status: String(newStatus),
        at: ts,
        by: String(byUser || 'نظام')
      });
    }
    return receipt;
  }

  function computeReceiptStageDurationsHours(r, nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const durations = {};
    const hist = Array.isArray(r && r.stageHistory) ? r.stageHistory : [];

    if (hist.length >= 1) {
      for (let i = 0; i < hist.length; i++) {
        const cur = hist[i];
        const stName = cur.status || cur.stage || '';
        if (!stName) continue;
        const start = _toMs(cur.at);
        if (!Number.isFinite(start)) continue;
        const isTerminal = stName === 'تم التسليم' || stName === 'ملغي' || stName === 'رفض العميل' || stName === 'تعذرت الصيانة';
        let end;
        if (i + 1 < hist.length) {
          end = _toMs(hist[i + 1].at);
        } else if (isTerminal) {
          end = start;
        } else {
          end = now;
        }
        if (Number.isFinite(end) && end >= start) {
          const hrs = (end - start) / 3600000;
          durations[stName] = _round2((durations[stName] || 0) + hrs);
        }
      }
      return durations;
    }

    // Fallback for legacy receipts without stageHistory
    const startMs = _toMs(r.receivedAt || r.createdAt || r.date);
    const compMs = _toMs(r.completedAt || r.deliveredAt || (r.status === 'مكتمل' || r.status === 'تم التسليم' ? r.updatedAt : ''));
    if (Number.isFinite(startMs)) {
      const endMs = Number.isFinite(compMs) && compMs >= startMs ? compMs : now;
      const key = (r.status === 'مكتمل' || r.status === 'تم التسليم') ? 'الصيانة' : (r.status || 'قيد الفحص');
      durations[key] = _round2(Math.max(0, (endMs - startMs) / 3600000));
    }
    return durations;
  }

  function computeMaintenanceCmmsMetrics(receipts, options) {
    const opts = options || {};
    const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const fromDate = opts.fromDate ? _toIsoDate(opts.fromDate) : '';
    const toDate = opts.toDate ? _toIsoDate(opts.toDate) : '';

    const list = (Array.isArray(receipts) ? receipts : []).filter(r => {
      if (!r) return false;
      const d = _toIsoDate(r.date || r.receivedAt || r.createdAt);
      if (fromDate && d && d < fromDate) return false;
      if (toDate && d && d > toDate) return false;
      return true;
    });

    let totalLabor = 0;
    let totalPartsSell = 0;
    let totalPartsBuy = 0;
    let totalOutsource = 0;
    let totalWarrantyLoss = 0;
    let totalBonus = 0;
    let totalNetProfit = 0;
    let completedCount = 0;
    let deliveredCount = 0;
    let approvedQuotes = 0;
    let totalQuotes = 0;

    // MTTR & TAT accumulators
    let activeRepairHoursSum = 0;
    let activeRepairSamples = 0;
    let tatHoursSum = 0;
    let tatSamples = 0;

    // Stage bottlenecks
    const stageSums = {};
    const stageCounts = {};

    // CSAT
    let csatPositive = 0;
    let csatScoreSum = 0;
    let csatTotal = 0;

    // Comebacks & FTFR
    const comebackByPrevId = new Set();
    const techStats = {};
    const categoryCounts = {};
    const modelDates = {};

    list.forEach(r => {
      const fin = computeReceiptFinancialBreakdown(r);
      const isCancelled = r.status === 'ملغي';
      if (!isCancelled) {
        totalLabor += fin.laborRevenue;
        totalPartsSell += fin.partsRevenue;
        totalPartsBuy += fin.partsBuyCost;
        totalOutsource += fin.outsourceCost;
        totalWarrantyLoss += fin.warrantyAbsorbedCost;
        totalBonus += fin.techBonus;
        totalNetProfit += fin.netWorkshopProfit;
      }

      const isCompleted = r.status === 'مكتمل' || r.status === 'تم التسليم';
      if (isCompleted) completedCount++;
      if (r.status === 'تم التسليم') deliveredCount++;

      if (r.customerApproval || r.status === 'رفض العميل' || r.quotationStatus) {
        totalQuotes++;
        if (r.customerApproval && r.customerApproval.approved) approvedQuotes++;
      }

      if (r.csat && (r.csat.rating || r.csat.score != null)) {
        csatTotal++;
        const scoreNum = r.csat.score != null ? Number(r.csat.score) : (r.csat.rating === 'great' ? 5 : (r.csat.rating === 'good' ? 4 : 2));
        csatScoreSum += scoreNum;
        if (r.csat.rating === 'great' || r.csat.rating === 'good' || scoreNum >= 4) {
          csatPositive++;
        }
      }

      const cat = (r.device && r.device.category) || 'أخرى';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;

      // Model dates for MTBF
      const brand = r.device ? (r.device.brand === 'أخرى' ? r.device.brandOther : r.device.brand) : '';
      const modelKey = [brand, (r.device && r.device.model) || ''].filter(Boolean).join(' ').trim();
      const recMs = _toMs(r.receivedAt || r.createdAt || r.date);
      if (modelKey && Number.isFinite(recMs)) {
        if (!modelDates[modelKey]) modelDates[modelKey] = [];
        modelDates[modelKey].push(recMs);
      }

      // Stage durations
      const durs = computeReceiptStageDurationsHours(r, nowMs);
      Object.entries(durs).forEach(([st, hrs]) => {
        if (hrs > 0) {
          stageSums[st] = (stageSums[st] || 0) + hrs;
          stageCounts[st] = (stageCounts[st] || 0) + 1;
        }
      });

      // Bench timer or stage-based active MTTR
      const benchMins = Array.isArray(r.workSessions)
        ? r.workSessions.reduce((s, ws) => s + Number(ws.minutes || 0), 0)
        : 0;
      if (isCompleted) {
        const compMs = _toMs(r.completedAt);
        const delivMs = _toMs(r.deliveredAt || r.completedAt || r.updatedAt);
        const stageRepairHrs = (durs['قيد الفحص'] || 0) + (durs['الصيانة'] || 0);
        const directMttrHrs = (Number.isFinite(recMs) && Number.isFinite(compMs) && compMs >= recMs) ? (compMs - recMs) / 3600000 : 0;
        const repairHrs = benchMins > 0
          ? benchMins / 60
          : (directMttrHrs > 0 ? directMttrHrs : stageRepairHrs);
        if (repairHrs > 0) {
          activeRepairHoursSum += repairHrs;
          activeRepairSamples++;
        }
        if (Number.isFinite(recMs) && Number.isFinite(delivMs) && delivMs >= recMs) {
          tatHoursSum += (delivMs - recMs) / 3600000;
          tatSamples++;
        }
      }

      // Comeback tracking
      const isComeback = Boolean(r.previousReceiptId || r.previousReceiptNumber) &&
        (r.comebackType === 'tech_fault' || r.comebackType === 'part_defect' || r.reIntakeReason === 'ضمان / صيانة راجعة');
      if (isComeback && (r.previousReceiptId || r.previousReceiptNumber)) {
        comebackByPrevId.add(String(r.previousReceiptId || r.previousReceiptNumber));
      }

      // Tech stats
      const tech = r.technician || 'غير محدد';
      if (!techStats[tech]) {
        techStats[tech] = {
          tech,
          total: 0,
          done: 0,
          labor: 0,
          partsSell: 0,
          netProfit: 0,
          comebacks: 0,
          techFaultComebacks: 0,
          repairHoursSum: 0,
          repairSamples: 0,
          csatPositive: 0,
          csatTotal: 0
        };
      }
      const ts = techStats[tech];
      ts.total++;
      if (isCompleted) ts.done++;
      if (!isCancelled) {
        ts.labor += fin.laborRevenue;
        ts.partsSell += fin.partsRevenue;
        ts.netProfit += fin.netWorkshopProfit;
      }
      if (isComeback) {
        ts.comebacks++;
        if (r.comebackType === 'tech_fault' || (!r.comebackType && r.reIntakeReason === 'ضمان / صيانة راجعة')) {
          ts.techFaultComebacks++;
        }
      }
      if (isCompleted) {
        const compMsT = _toMs(r.completedAt);
        const directT = (Number.isFinite(recMs) && Number.isFinite(compMsT) && compMsT >= recMs) ? (compMsT - recMs) / 3600000 : 0;
        const rh = benchMins > 0 ? benchMins / 60 : (directT > 0 ? directT : ((durs['قيد الفحص'] || 0) + (durs['الصيانة'] || 0)));
        if (rh > 0) {
          ts.repairHoursSum += rh;
          ts.repairSamples++;
          ts.mttrSum = (ts.mttrSum || 0) + rh;
          ts.mttrCount = (ts.mttrCount || 0) + 1;
        }
      }
      if (r.csat && (r.csat.rating || r.csat.score != null)) {
        ts.csatTotal++;
        const sNum = r.csat.score != null ? Number(r.csat.score) : (r.csat.rating === 'great' ? 5 : (r.csat.rating === 'good' ? 4 : 2));
        if (r.csat.rating === 'great' || r.csat.rating === 'good' || sNum >= 4) ts.csatPositive++;
      }
    });

    // Compute MTBF (average days between failures for repeat models)
    let mtbfDaysSum = 0;
    let mtbfIntervals = 0;
    Object.values(modelDates).forEach(arr => {
      if (arr.length < 2) return;
      arr.sort((a, b) => a - b);
      for (let i = 1; i < arr.length; i++) {
        const diffDays = (arr[i] - arr[i - 1]) / 86400000;
        if (diffDays >= 0) {
          mtbfDaysSum += diffDays;
          mtbfIntervals++;
        }
      }
    });

    const stageBottlenecks = Object.keys(stageSums).map(st => ({
      stage: st,
      avgHours: _round2(stageSums[st] / Math.max(1, stageCounts[st])),
      count: stageCounts[st],
      samples: stageCounts[st]
    })).sort((a, b) => b.avgHours - a.avgHours);

    const techRows = Object.values(techStats).map(t => ({
      ...t,
      labor: _round2(t.labor),
      partsSell: _round2(t.partsSell),
      netProfit: _round2(t.netProfit),
      completionRate: t.total ? Math.round((t.done / t.total) * 100) : 0,
      comebackRate: t.done ? _round2((t.comebacks / t.done) * 100) : 0,
      ftfrPct: t.done ? _round2(Math.max(0, 100 - (t.comebacks / t.done) * 100)) : 100,
      avgMttrHours: t.repairSamples ? _round2(t.repairHoursSum / t.repairSamples) : 0,
      csatPct: t.csatTotal ? Math.round((t.csatPositive / t.csatTotal) * 100) : null
    })).sort((a, b) => b.netProfit - a.netProfit);

    const totalComebacks = comebackByPrevId.size;
    const ftfrPct = completedCount > 0 ? _round2(Math.max(0, ((completedCount - totalComebacks) / completedCount) * 100)) : 100;
    const comebackRatePct = completedCount > 0 ? _round2((totalComebacks / completedCount) * 100) : 0;
    const grossRevenue = _round2(totalLabor + totalPartsSell);
    const partsMargin = _round2(totalPartsSell - totalPartsBuy);
    const completionRate = list.length ? Math.round((completedCount / list.length) * 100) : 0;
    const quoteApprovalRate = totalQuotes ? Math.round((approvedQuotes / totalQuotes) * 100) : 0;
    const csatAvg = csatTotal ? _round2(csatScoreSum / csatTotal) : 0;

    return {
      totalCount: list.length,
      totalReceipts: list.length,
      completedCount,
      deliveredCount,
      completionRate,
      completionRatePct: completionRate,
      totalLabor: _round2(totalLabor),
      laborRevenue: _round2(totalLabor),
      totalPartsSell: _round2(totalPartsSell),
      partsRevenue: _round2(totalPartsSell),
      totalPartsBuy: _round2(totalPartsBuy),
      partsBuyCost: _round2(totalPartsBuy),
      partsMargin,
      grossRevenue,
      totalOutsource: _round2(totalOutsource),
      outsourceCost: _round2(totalOutsource),
      totalWarrantyLoss: _round2(totalWarrantyLoss),
      warrantyAbsorbedCost: _round2(totalWarrantyLoss),
      totalBonus: _round2(totalBonus),
      totalNetProfit: _round2(totalNetProfit),
      trueNetProfit: _round2(totalNetProfit),
      avgMttrHours: activeRepairSamples ? _round2(activeRepairHoursSum / activeRepairSamples) : 0,
      avgTatHours: tatSamples ? _round2(tatHoursSum / tatSamples) : 0,
      mtbfDays: mtbfIntervals ? _round2(mtbfDaysSum / mtbfIntervals) : 0,
      ftfrPct,
      comebackCount: totalComebacks,
      comebackRatePct,
      quoteApprovalRate,
      quoteApprovalPct: quoteApprovalRate,
      csatPct: csatTotal ? Math.round((csatPositive / csatTotal) * 100) : null,
      csatAvg,
      csatCount: csatTotal,
      stageBottlenecks,
      categoryCounts,
      techStats,
      techRows
    };
  }

  /* =========================================================================
     5. Smart Min/Max Reordering Engine (Odoo 20 Stock Built-In)
     ========================================================================= */

  function computeSmartReorderSuggestions(appState, options) {
    const st = appState || {};
    const opts = options || {};
    const windowDays = Math.max(7, Number(opts.windowDays) || 60);
    const defaultLeadDays = Math.max(1, Number(opts.leadTimeDays) || 5);
    const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const cutoffMs = nowMs - windowDays * 86400000;

    const inventory = Array.isArray(st.inventory) ? st.inventory : [];
    const receipts = Array.isArray(st.receipts) ? st.receipts : [];
    const sales = Array.isArray(st.sales) ? st.sales : [];
    const purchases = Array.isArray(st.purchases) ? st.purchases : [];

    // 1. Consumption & Reserved quantities per itemId
    const consumedMap = new Map();
    const reservedMap = new Map();
    const waitingReceiptsMap = new Map();

    receipts.forEach(r => {
      if (!r) return;
      const rMs = _toMs(r.date || r.receivedAt || r.createdAt);
      const isClosed = r.status === 'تم التسليم' || r.status === 'ملغي' || r.status === 'رفض العميل';
      (Array.isArray(r.partsList) ? r.partsList : []).forEach(rawP => {
        const p = normalizePartLine(rawP);
        if (p.opType !== 'add' || !p.itemId) return;
        const idStr = String(p.itemId);
        if (Number.isFinite(rMs) && rMs >= cutoffMs && r.status !== 'ملغي' && r.status !== 'رفض العميل') {
          consumedMap.set(idStr, (consumedMap.get(idStr) || 0) + p.qty);
        }
        if (!isClosed && !p.isStockDeducted) {
          reservedMap.set(idStr, (reservedMap.get(idStr) || 0) + p.qty);
        }
        if (r.status === 'بانتظار قطعة غيار') {
          waitingReceiptsMap.set(idStr, (waitingReceiptsMap.get(idStr) || 0) + 1);
        }
      });
    });

    sales.forEach(s => {
      if (!s || s.IsReturned) return;
      const sMs = _toMs(s.Date || s.date);
      if (!Number.isFinite(sMs) || sMs < cutoffMs) return;
      let items = [];
      if (Array.isArray(s.Items)) items = s.Items;
      else if (typeof s.ItemsJSON === 'string') {
        try { const parsed = JSON.parse(s.ItemsJSON); if (Array.isArray(parsed)) items = parsed; } catch (e) { /* ignore */ }
      }
      items.forEach(it => {
        const idStr = String((it && (it.itemId || it.ID || it.id)) || '');
        if (idStr) consumedMap.set(idStr, (consumedMap.get(idStr) || 0) + Math.max(1, Number(it.qty || it.Qty || 1)));
      });
    });

    // 2. Last supplier per item from purchases
    const lastSupplierMap = new Map();
    purchases.forEach(pur => {
      if (!pur || !pur.Supplier) return;
      let items = [];
      if (Array.isArray(pur.Items)) items = pur.Items;
      else if (typeof pur.ItemsJSON === 'string') {
        try { const parsed = JSON.parse(pur.ItemsJSON); if (Array.isArray(parsed)) items = parsed; } catch (e) { /* ignore */ }
      }
      items.forEach(it => {
        const idStr = String((it && (it.ItemID || it.itemId || it.ID || it.id)) || '');
        const nameKey = _normText((it && (it.Name || it.name)) || '');
        if (idStr) lastSupplierMap.set(idStr, pur.Supplier);
        if (nameKey) lastSupplierMap.set('name:' + nameKey, pur.Supplier);
      });
      if (pur.ItemsSummary) {
        lastSupplierMap.set('summary:' + _normText(pur.ItemsSummary), pur.Supplier);
      }
    });

    const suggestions = [];
    inventory.forEach(it => {
      if (!it || (opts.category && (it.Category || 'صيانة') !== opts.category)) return;
      const idStr = String(it.ID || '');
      const onHand = _round2(it.Quantity || 0);
      const reserved = _round2(reservedMap.get(idStr) || 0);
      const forecasted = _round2(onHand - reserved);
      const consumed = _round2(consumedMap.get(idStr) || 0);
      const dailyBurnRate = _round2(consumed / windowDays);
      const leadDays = Math.max(1, Number(it.LeadTimeDays || defaultLeadDays));

      const currentMin = Number(it.MinStock != null ? it.MinStock : 2);
      const currentMax = Number(it.MaxStock != null ? it.MaxStock : Math.max(currentMin * 3, 6));

      const suggestedMin = consumed > 0
        ? Math.max(1, Math.ceil(dailyBurnRate * leadDays * 1.5))
        : currentMin;
      const suggestedMax = consumed > 0
        ? Math.max(suggestedMin + 2, Math.ceil(dailyBurnRate * 30))
        : Math.max(suggestedMin * 2, currentMax);

      const waitingCount = waitingReceiptsMap.get(idStr) || 0;
      const needsReorder = forecasted <= suggestedMin || waitingCount > 0;
      const orderQty = needsReorder ? Math.max(waitingCount, Math.ceil(suggestedMax - forecasted)) : 0;
      const normName = _normText(it.Name);
      let supplier = it.PreferredSupplier || lastSupplierMap.get(idStr) || lastSupplierMap.get('name:' + normName) || '';
      if (!supplier && normName) {
        for (const [k, v] of lastSupplierMap.entries()) {
          if (k.startsWith('summary:') && k.slice(8).includes(normName)) { supplier = v; break; }
        }
      }
      if (!supplier) supplier = 'غير محدد';
      const unitCost = _round2(it.PurchasePrice || 0);

      suggestions.push({
        itemId: idStr,
        name: it.Name || '',
        category: it.Category || 'صيانة',
        sku: it.SKU || it.Barcode || '',
        onHand,
        reserved,
        forecasted,
        consumedInWindow: consumed,
        dailyBurnRate,
        dailyBurn: dailyBurnRate,
        currentMin,
        currentMax,
        suggestedMin,
        suggestedMax,
        orderQty: Math.max(0, orderQty),
        estimatedOrderCost: _round2(Math.max(0, orderQty) * unitCost),
        estimatedCost: _round2(Math.max(0, orderQty) * unitCost),
        waitingReceipts: waitingCount,
        supplier,
        preferredSupplier: supplier,
        needsReorder,
        urgency: forecasted <= 0 || waitingCount > 0 ? 'critical' : (forecasted <= suggestedMin ? 'warning' : 'ok')
      });
    });

    const sorted = suggestions.sort((a, b) => {
      const rank = { critical: 0, warning: 1, ok: 2 };
      if (rank[a.urgency] !== rank[b.urgency]) return rank[a.urgency] - rank[b.urgency];
      return b.consumedInWindow - a.consumedInWindow;
    });
    return opts.onlyNeedsReorder ? sorted.filter(x => x.needsReorder) : sorted;
  }

  /* =========================================================================
     6. Chatter Field Audit Diffs & Scheduled Next Activities
     ========================================================================= */

  const TRACKED_RECEIPT_FIELDS = [
    { key: 'status', label: 'الحالة' },
    { key: 'technician', label: 'الفني المسؤول' },
    { key: 'cost', label: 'أجور الصيانة' },
    { key: 'partsCost', label: 'قطع الغيار' },
    { key: 'deliveryDate', label: 'موعد التسليم' },
    { key: 'warrantyMonths', label: 'مدة الضمان (شهور)' },
    { key: 'binLocation', label: 'رقم الرف/الدرج' },
    { key: 'team', label: 'فريق الصيانة' },
    { key: 'isUnderWarranty', label: 'تحت الضمان' },
    { key: 'kanbanState', label: 'جاهزية المرحلة' }
  ];

  function computeReceiptFieldDiffs(beforeObj, afterObj) {
    if (!beforeObj || !afterObj) return [];
    const diffs = [];
    TRACKED_RECEIPT_FIELDS.forEach(f => {
      const prev = beforeObj[f.key] == null ? '' : String(beforeObj[f.key]);
      const next = afterObj[f.key] == null ? '' : String(afterObj[f.key]);
      if (prev !== next) {
        diffs.push({
          field: f.key,
          label: f.label,
          from: prev || '—',
          to: next || '—'
        });
      }
    });
    return diffs;
  }

  function appendChatterEvent(receipt, ev) {
    if (!receipt || !ev) return receipt;
    if (!Array.isArray(receipt.chatterEvents)) receipt.chatterEvents = [];
    receipt.chatterEvents.unshift({
      id: ev.id || ('cev_' + Date.now() + '_' + Math.floor(Math.random() * 10000)),
      cat: ev.cat || 'note', // 'note' | 'diff' | 'comm' | 'activity'
      author: String(ev.author || 'نظام'),
      at: ev.at || new Date().toISOString(),
      pinned: Boolean(ev.pinned),
      text: String(ev.text || ''),
      diffs: Array.isArray(ev.diffs) ? ev.diffs : undefined
    });
    if (receipt.chatterEvents.length > 150) {
      // Keep pinned notes + latest 140 events
      const pinned = receipt.chatterEvents.filter(x => x.pinned);
      const rest = receipt.chatterEvents.filter(x => !x.pinned).slice(0, 140);
      receipt.chatterEvents = pinned.concat(rest);
    }
    return receipt;
  }

  function getReceiptActivityStatus(receipt, todayIso) {
    const today = todayIso || new Date().toISOString().slice(0, 10);
    const acts = Array.isArray(receipt && receipt.activities) ? receipt.activities.filter(a => a && !a.done) : [];
    if (!acts.length) return { state: 'none', status: 'none', count: 0, next: null };
    const sorted = acts.slice().sort((a, b) => String(a.dueDate || '9999-99-99').localeCompare(String(b.dueDate || '9999-99-99')));
    const next = sorted[0];
    const due = _toIsoDate(next.dueDate);
    let state = 'planned'; // green
    if (due && due < today) state = 'overdue'; // red
    else if (due === today) state = 'today'; // amber
    return { state, status: state, count: acts.length, next };
  }

  function doesReceiptNeedAction(receipt, todayIso, nowMs) {
    if (!receipt) return false;
    const st = String(receipt.status || '');
    if (st === 'تم التسليم' || st === 'ملغي') return false;
    const act = getReceiptActivityStatus(receipt, todayIso);
    if (act.state === 'overdue' || act.state === 'today') return true;
    if (receipt.kanbanState === 'blocked') return true;
    if (!receipt.technician && (st === 'قيد الفحص' || st === 'الصيانة')) return true;
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    if (st === 'بانتظار موافقة العميل') {
      const refMs = _toMs(receipt.updatedAt || receipt.receivedAt || receipt.date);
      if (Number.isFinite(refMs) && (now - refMs) >= 24 * 3600000) return true;
    }
    return false;
  }

  /* =========================================================================
     7. Offline Similar-Case Resolver (Odoo 20 AI-Assisted Resolution Memory)
     ========================================================================= */

  function findSimilarSolvedReceipts(targetReceipt, allReceipts, limit) {
    if (!targetReceipt || !Array.isArray(allReceipts)) return [];
    const maxRes = Number(limit) > 0 ? Number(limit) : 5;
    const tId = String(targetReceipt.id || '');
    const tCat = _normText(targetReceipt.device && targetReceipt.device.category);
    const tBrand = _normText(targetReceipt.device && (targetReceipt.device.brand === 'أخرى' ? targetReceipt.device.brandOther : targetReceipt.device.brand));
    const tModel = _normText(targetReceipt.device && targetReceipt.device.model);
    const tFaults = (Array.isArray(targetReceipt.faults) ? targetReceipt.faults : []).map(_normText).filter(Boolean);
    const tNotes = _normText(targetReceipt.faultNotes || '');

    const scored = [];
    allReceipts.forEach(r => {
      if (!r || String(r.id || '') === tId) return;
      if (r.status !== 'مكتمل' && r.status !== 'تم التسليم') return;
      const rCat = _normText(r.device && r.device.category);
      const rBrand = _normText(r.device && (r.device.brand === 'أخرى' ? r.device.brandOther : r.device.brand));
      const rModel = _normText(r.device && r.device.model);
      const rFaults = (Array.isArray(r.faults) ? r.faults : []).map(_normText).filter(Boolean);

      let score = 0;
      if (tCat && rCat === tCat) score += 20;
      if (tBrand && rBrand === tBrand) score += 30;
      if (tModel && rModel && (rModel === tModel || rModel.includes(tModel) || tModel.includes(rModel))) score += 45;
      tFaults.forEach(tf => {
        if (rFaults.some(rf => rf === tf || rf.includes(tf) || tf.includes(rf))) score += 25;
      });
      if (tNotes && r.faultNotes) {
        const words = tNotes.split(' ').filter(w => w.length >= 4);
        const rNotesNorm = _normText(r.faultNotes);
        words.forEach(w => { if (rNotesNorm.includes(w)) score += 6; });
      }
      if (score >= 45) {
        scored.push({ receipt: r, score });
      }
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, maxRes).map(x => ({
      id: x.receipt.id,
      receiptNumber: x.receipt.receiptNumber,
      score: x.score,
      device: `${(x.receipt.device && x.receipt.device.brand) || ''} ${(x.receipt.device && x.receipt.device.model) || ''}`.trim(),
      faults: Array.isArray(x.receipt.faults) ? x.receipt.faults : [],
      resolutionNotes: (x.receipt.benchLog && x.receipt.benchLog.actionTaken) || x.receipt.faultNotes || '',
      cost: _round2(x.receipt.cost || 0),
      partsCost: _round2(x.receipt.partsCost || 0),
      partsList: Array.isArray(x.receipt.partsList) ? x.receipt.partsList : [],
      serviceItems: Array.isArray(x.receipt.serviceItems) ? x.receipt.serviceItems : [],
      date: _toIsoDate(x.receipt.date)
    }));
  }

  function findCompatibleInventoryParts(targetReceipt, inventoryList, limit) {
    if (!targetReceipt || !Array.isArray(inventoryList)) return [];
    const maxRes = Number(limit) > 0 ? Number(limit) : 8;
    const brand = _normText(targetReceipt.device && (targetReceipt.device.brand === 'أخرى' ? targetReceipt.device.brandOther : targetReceipt.device.brand));
    const model = _normText(targetReceipt.device && targetReceipt.device.model);
    const faults = (Array.isArray(targetReceipt.faults) ? targetReceipt.faults : []).map(_normText);
    const tokens = [brand, ...model.split(' '), ...faults.join(' ').split(' ')].filter(t => t.length >= 2);

    const matches = [];
    inventoryList.forEach(it => {
      if (!it) return;
      const hay = _normText([it.Name, it.CompatibleModels, it.SubCategory, it.Category].join(' '));
      let score = 0;
      if ((it.Category || 'صيانة') === 'صيانة') score += 5;
      if (model && hay.includes(model)) score += 50;
      tokens.forEach(tok => { if (hay.includes(tok)) score += 12; });
      if (score >= 17) matches.push({ item: it, score });
    });

    matches.sort((a, b) => b.score - a.score);
    return matches.slice(0, maxRes).map(m => m.item);
  }

  /* =========================================================================
     8. Automated Technician Commissions Engine (with Comeback Clawback)
     ========================================================================= */

  function computeTechnicianCommissions(receipts, techNameOrRule, ruleOrPeriod, periodOpts) {
    // Support BOTH:
    // A) Single-tech: computeTechnicianCommissions(receipts, 'أحمد', rule, periodOpts)
    // B) All-techs map: computeTechnicianCommissions(receipts, rule, periodOpts)
    if (techNameOrRule && typeof techNameOrRule === 'object') {
      const ruleObj = techNameOrRule;
      const pOpts = ruleOrPeriod || {};
      const techSet = new Set();
      (Array.isArray(receipts) ? receipts : []).forEach(r => {
        if (!r) return;
        if (r.technician) techSet.add(String(r.technician).trim());
        (Array.isArray(r.techHandoffs) ? r.techHandoffs : []).forEach(h => {
          if (h && h.fromTech) techSet.add(String(h.fromTech).trim());
          if (h && h.toTech) techSet.add(String(h.toTech).trim());
        });
      });
      const outMap = {};
      techSet.forEach(tName => {
        if (!tName) return;
        const res = computeTechnicianCommissions(receipts, tName, ruleObj, pOpts);
        const gross = _round2(res.rows.filter(x => x.finalBonus > 0).reduce((s, x) => s + x.finalBonus, 0));
        outMap[tName] = {
          techName: tName,
          jobsCount: res.rows.length,
          grossCommission: gross,
          clawback: res.totalClawback,
          netCommission: res.totalCommission,
          rows: res.rows
        };
      });
      return outMap;
    }

    const techName = techNameOrRule;
    const rule = ruleOrPeriod;
    const opts = periodOpts || {};
    const fromDate = opts.fromDate ? _toIsoDate(opts.fromDate) : '';
    const toDate = opts.toDate ? _toIsoDate(opts.toDate) : '';
    const rCfg = Object.assign({
      mode: 'labor_pct', // 'labor_pct' | 'net_profit_pct' | 'fixed_per_device' | 'fixed_per_job'
      rate: 20,          // % or fixed EGP
      deductOnTechComeback: true,
      requireDeliveredAndPaid: true
    }, rule || {});

    const cleanTech = String(techName || '').trim();
    const rows = [];
    let totalCommission = 0;
    let totalClawback = 0;

    (Array.isArray(receipts) ? receipts : []).forEach(r => {
      if (!r || !cleanTech) return;
      const d = _toIsoDate(r.deliveredAt || r.completedAt || r.date);
      if (fromDate && d && d < fromDate) return;
      if (toDate && d && d > toDate) return;

      // Support multi-tech handoffs commission splitting (both toTech and fromTech)
      let sharePct = 0;
      const handoffs = Array.isArray(r.techHandoffs) ? r.techHandoffs : [];
      if (handoffs.length > 0) {
        const myTo = handoffs.filter(h => String(h.toTech || h.tech || '').trim() === cleanTech);
        if (myTo.length > 0) {
          sharePct = myTo.reduce((s, h) => s + Number(h.commissionSplitPct || 0), 0);
        } else {
          const myFrom = handoffs.filter(h => String(h.fromTech || '').trim() === cleanTech);
          if (myFrom.length > 0) {
            const handedOutPct = myFrom.reduce((s, h) => s + Number(h.commissionSplitPct || 0), 0);
            sharePct = Math.max(0, 100 - handedOutPct);
          }
        }
      }
      if (sharePct <= 0 && String(r.technician || '').trim() === cleanTech) {
        const othersPct = handoffs
          .filter(h => String(h.toTech || h.tech || '').trim() !== cleanTech)
          .reduce((s, h) => s + Number(h.commissionSplitPct || 0), 0);
        sharePct = Math.max(0, 100 - othersPct);
      }
      if (sharePct <= 0) return;

      const fin = computeReceiptFinancialBreakdown(r);
      const isDelivered = r.status === 'تم التسليم' || r.status === 'مكتمل';
      const remaining = Math.max(0, fin.totalCustomerDue - Math.max(0, Number(r.deposit || 0) - Number(r.refunded || 0)));
      const isPaid = Boolean(r.paid) || remaining <= 0.01;
      const eligible = !rCfg.requireDeliveredAndPaid || (isDelivered && isPaid);

      // Comeback clawback check
      const isTechComeback = Boolean(r.previousReceiptId || r.previousReceiptNumber) &&
        (r.comebackType === 'tech_fault' || (!r.comebackType && r.reIntakeReason === 'ضمان / صيانة راجعة'));

      let baseAmount = 0;
      let calculated = 0;
      const isFixedMode = rCfg.mode === 'fixed_per_device' || rCfg.mode === 'fixed_per_job';
      if (isTechComeback && rCfg.deductOnTechComeback) {
        const clawBase = fin.laborRevenue > 0 ? fin.laborRevenue : (fin.warrantyAbsorbedCost || Number(r.cost || 0) || 50);
        const penalty = r.comebackPenalty != null
          ? Number(r.comebackPenalty)
          : (isFixedMode ? Number(rCfg.rate || 0) : _round2(clawBase * (Number(rCfg.rate || 0) / 100)));
        calculated = -Math.abs(_round2(penalty));
        totalClawback += Math.abs(calculated);
      } else if (eligible && !fin.isUnderWarranty) {
        if (rCfg.mode === 'net_profit_pct') {
          baseAmount = Math.max(0, fin.netWorkshopProfit);
          calculated = _round2(baseAmount * (Number(rCfg.rate || 0) / 100) * (sharePct / 100));
        } else if (isFixedMode) {
          baseAmount = 1;
          calculated = _round2(Number(rCfg.rate || 0) * (sharePct / 100));
        } else {
          baseAmount = Math.max(0, fin.laborRevenue);
          calculated = _round2(baseAmount * (Number(rCfg.rate || 0) / 100) * (sharePct / 100));
        }
      }

      const finalBonus = r.bonus !== '' && r.bonus != null ? _round2(r.bonus) : calculated;
      totalCommission += finalBonus;

      rows.push({
        receiptId: r.id,
        receiptNumber: r.receiptNumber,
        date: d,
        device: `${(r.device && r.device.category) || ''} ${(r.device && r.device.brand) || ''} ${(r.device && r.device.model) || ''}`.trim(),
        status: r.status,
        eligible,
        isTechComeback,
        sharePct,
        laborRevenue: fin.laborRevenue,
        netProfit: fin.netWorkshopProfit,
        suggestedBonus: calculated,
        finalBonus
      });
    });

    return {
      techName: cleanTech,
      rule: rCfg,
      rows,
      totalCommission: _round2(totalCommission),
      totalClawback: _round2(totalClawback)
    };
  }

  /* =========================================================================
     9. Extended Receipt JSON Pack/Unpack (Zero-Breakage Google Sheets Sync)
     ========================================================================= */

  const EXT_RECEIPT_KEYS = [
    'binLocation', 'team', 'priority', 'kanbanState', 'blockedReason', 'estimatedHours',
    'isUnderWarranty', 'warrantyAbsorbedCost', 'comebackType', 'customerSignature',
    'deliverySignature', 'deliveryRecipient', 'deliveryAccessoriesChecked',
    'qaChecklist', 'qcReport', 'benchLog', 'techHandoffs', 'outsource',
    'chatterEvents', 'activities', 'stageHistory', 'workSessions', 'csat',
    'warrantyClaim', 'partQualityOptions', 'quoteOptions'
  ];

  function packReceiptExtJson(receipt) {
    if (!receipt || typeof receipt !== 'object') return '';
    const ext = {};
    let hasAny = false;
    EXT_RECEIPT_KEYS.forEach(k => {
      const v = receipt[k];
      if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)) {
        ext[k] = v;
        hasAny = true;
      }
    });
    if (!hasAny) return '';
    try {
      const str = JSON.stringify(ext);
      // Respect Google Sheets 50k char cell limit safely (trim huge signatures only if exceeding 42k)
      if (str.length <= 42000) return str;
      const slim = Object.assign({}, ext);
      if (slim.customerSignature && String(slim.customerSignature).length > 12000) slim.customerSignature = '';
      if (slim.deliverySignature && String(slim.deliverySignature).length > 12000) slim.deliverySignature = '';
      return JSON.stringify(slim).slice(0, 42000);
    } catch (e) {
      return '';
    }
  }

  function unpackReceiptExtJson(rawExt, targetReceipt) {
    const target = targetReceipt || {};
    let parsed = null;
    if (rawExt && typeof rawExt === 'object') parsed = rawExt;
    else if (typeof rawExt === 'string' && rawExt.trim()) {
      try { parsed = JSON.parse(rawExt); } catch (e) { parsed = null; }
    }
    if (parsed && typeof parsed === 'object') {
      EXT_RECEIPT_KEYS.forEach(k => {
        if (target[k] === undefined && parsed[k] !== undefined) {
          target[k] = parsed[k];
        }
      });
    }
    // Safe defaults
    if (!target.team) target.team = inferRepairTeam(target.device, target.faults, target.status);
    if (!target.priority) target.priority = 'normal';
    if (!target.kanbanState) target.kanbanState = 'normal';
    if (!Array.isArray(target.techHandoffs)) target.techHandoffs = [];
    if (!Array.isArray(target.chatterEvents)) target.chatterEvents = [];
    if (!Array.isArray(target.activities)) target.activities = [];
    if (!Array.isArray(target.stageHistory)) target.stageHistory = [];
    if (!Array.isArray(target.workSessions)) target.workSessions = [];
    if (target.estimatedHours == null) target.estimatedHours = estimateRepairHours(target.device, target.faults);
    return target;
  }

  return {
    DEFAULT_REPAIR_TEAMS,
    DEFAULT_QA_CHECKLISTS,
    POST_REPAIR_QC_ITEMS,
    EXT_RECEIPT_KEYS,
    getChecklistTemplateForCategory,
    inferRepairTeam,
    isHighRiskIntake,
    estimateRepairHours,
    normalizePartLine,
    computeReceiptPartsTotals,
    computeReceiptFinancialBreakdown,
    recordReceiptStageTransition,
    computeReceiptStageDurationsHours,
    computeMaintenanceCmmsMetrics,
    computeSmartReorderSuggestions,
    computeReceiptFieldDiffs,
    appendChatterEvent,
    getReceiptActivityStatus,
    doesReceiptNeedAction,
    findSimilarSolvedReceipts,
    findCompatibleInventoryParts,
    computeTechnicianCommissions,
    packReceiptExtJson,
    unpackReceiptExtJson
  };
});
