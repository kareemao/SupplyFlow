/* ============================================================================
 * mock-data.js — SIMULATED reference data (all fictitious).
 *   • Procurement categories + required specification fields (Agent 1)
 *   • Supplier master: "ERP registered" + "B2B directory"           (Agent 2)
 *   • Seven-check supplier qualification results
 *   • Market price references                                         (Agent 4)
 * In the real build these come from Dataverse tables / custom connectors.
 * ========================================================================== */
(function (global) {
  'use strict';

  const SITES = ['Main Plant', 'Regional Distribution Centre', 'Service Hub'];
  const VETTING_CHECKS = ['Company registry', 'Tax status', 'Supplier diversity', 'Bank', 'Credit', 'Fraud', 'Sanctions'];
  const USD_ZAR = 18.20; // mock fixed rate, labelled in UI

  // ---- Categories & required specification fields ------------------------
  const CATEGORIES = {
    valves: {
      label: 'Valves', type: 'Product', unit: 'each', icon: '🔩',
      keywords: ['valve', 'gate valve', 'globe', 'ball valve', 'butterfly', 'check valve', 'dn', 'flange'],
      fields: [
        { key: 'valveType', label: 'Valve type', options: ['Gate', 'Globe', 'Ball', 'Butterfly', 'Check'], q: 'Which valve type is required (gate, globe, ball, butterfly or check)?' },
        { key: 'size', label: 'Nominal size', options: ['DN25', 'DN50', 'DN80', 'DN100', 'DN150', 'DN200'], q: 'What nominal size (DN) is required?' },
        { key: 'pressureClass', label: 'Pressure class', options: ['ASME 150', 'ASME 300', 'ASME 600', 'PN16', 'PN40'], q: 'What pressure class / rating must the valve meet (e.g. ASME 300)?' },
        { key: 'material', label: 'Body material', options: ['Carbon steel (WCB)', 'Stainless steel (CF8M)', 'Duplex', 'Cast iron'], q: 'What body material is required for the process fluid?' },
        { key: 'endConnection', label: 'End connection', options: ['Flanged RF', 'Butt weld', 'Threaded', 'Socket weld'], q: 'What end connection is needed (flanged RF, butt weld, threaded, socket weld)?' },
        { key: 'certificates', label: 'Test certificates', options: ['EN 10204 3.1 + API 598 test', 'EN 10204 3.1', 'EN 10204 2.2', 'None'], q: 'Which test certificates must accompany delivery?' }
      ]
    },
    pumps: {
      label: 'Pumps', type: 'Product', unit: 'each', icon: '⚙️',
      keywords: ['pump', 'centrifugal', 'impeller', 'positive displacement'],
      fields: [
        { key: 'pumpType', label: 'Pump type', options: ['Centrifugal', 'Positive displacement', 'Submersible'], q: 'Which pump type is required?' },
        { key: 'flowRate', label: 'Flow rate', options: ['25 m³/h', '50 m³/h', '100 m³/h', '200 m³/h'], q: 'What duty flow rate is required (m³/h)?' },
        { key: 'head', label: 'Head', options: ['20 m', '40 m', '60 m', '80 m'], q: 'What differential head is required (m)?' },
        { key: 'material', label: 'Wetted material', options: ['Cast iron', 'Stainless steel 316', 'Duplex'], q: 'What wetted-part material is needed?' },
        { key: 'atex', label: 'Hazardous-area rating', options: ['Zone 1 (ATEX)', 'Zone 2 (ATEX)', 'Non-hazardous'], q: 'What hazardous-area (ATEX) zone will it operate in?' }
      ]
    },
    ppe: {
      label: 'PPE & safety equipment', type: 'Product', unit: 'each', icon: '🦺',
      keywords: ['ppe', 'safety boot', 'coverall', 'hard hat', 'gloves', 'safety equipment', 'goggles'],
      fields: [
        { key: 'itemType', label: 'Item type', options: ['Flame-retardant coveralls', 'Safety boots', 'Chemical gloves', 'Hard hats'], q: 'Which PPE item is required?' },
        { key: 'standard', label: 'Standard', options: ['ISO 11612', 'ISO 20345', 'EN 374', 'ANSI/ISEA 105'], q: 'Which safety standard must it comply with?' },
        { key: 'sizes', label: 'Size breakdown', options: ['Mixed (supply size list)', 'Single size'], q: 'Please provide the size breakdown.' }
      ]
    },
    calibration: {
      label: 'Instrument calibration service', type: 'Service', unit: 'instrument', icon: '📏',
      keywords: ['calibrat', 'instrument', 'transmitter', 'gauge'],
      fields: [
        { key: 'instruments', label: 'Instrument types', options: ['Pressure transmitters', 'Temperature transmitters', 'Flow meters', 'Mixed'], q: 'Which instrument types must be calibrated?' },
        { key: 'accreditation', label: 'Accreditation', options: ['ISO/IEC 17025', 'None required'], q: 'Is ISO/IEC 17025 accreditation required?' },
        { key: 'location', label: 'Service location', options: ['On-site', 'Off-site (vendor lab)'], q: 'Must the service be on-site or may instruments go to the vendor lab?' }
      ]
    },
    scaffolding: {
      label: 'Scaffolding service', type: 'Service', unit: 'week', icon: '🏗️',
      keywords: ['scaffold'],
      fields: [
        { key: 'scope', label: 'Scope / area', options: ['Column access', 'Tank access', 'Pipe rack', 'Mixed shutdown scope'], q: 'Which area/equipment needs scaffolding access?' },
        { key: 'height', label: 'Working height', options: ['Up to 10 m', '10–30 m', 'Above 30 m'], q: 'What is the maximum working height?' },
        { key: 'certification', label: 'Scaffold certification', options: ['EN 12811 + competent inspector', 'Not specified'], q: 'Which scaffold safety certification is required?' }
      ]
    },
    // No vendors exist for this category in the mock ERP master / B2B directory —
    // it demonstrates the internet-search fallback (Agent 2) and web price search (Agent 4).
    gaskets: {
      label: 'Gaskets & seals', type: 'Product', unit: 'each', icon: '⭕',
      keywords: ['gasket', 'spiral wound', 'rtj', 'ring type joint', 'seal'],
      fields: [
        { key: 'gasketType', label: 'Gasket type', options: ['Spiral wound', 'Ring-type joint (RTJ)', 'Compressed fibre sheet'], q: 'Which gasket type is required (spiral wound, RTJ or sheet)?' },
        { key: 'size', label: 'Nominal size', options: ['DN50', 'DN100', 'DN150', 'DN200'], q: 'What flange size (DN) is it for?' },
        { key: 'pressureClass', label: 'Pressure class', options: ['ASME 150', 'ASME 300', 'ASME 600'], q: 'What flange pressure class?' },
        { key: 'material', label: 'Winding / filler', options: ['316L / graphite', '316L / PTFE', 'Soft iron (RTJ)'], q: 'Which winding and filler material?' }
      ]
    }
  };
  const COMMON_FIELDS = [
    { key: 'quantity', label: 'Quantity', q: 'How many units are required?' },
    { key: 'site', label: 'Delivery site', q: 'Which site must it be delivered to / performed at?' },
    { key: 'requiredBy', label: 'Required-by date', q: 'By what date is it required on site?' }
  ];

  // ---- deterministic pseudo-random -----------------------------------------
  function seeded(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }

  function vetting(id, overrides = {}) {
    const r = seeded(id + 'vet');
    const out = {};
    VETTING_CHECKS.forEach(c => {
      const x = r();
      let status = x > 0.12 ? 'Pass' : (x > 0.04 ? 'Review required' : 'Flag');
      out[c] = { status, ref: `SIM-${c.replace(/[^A-Z]/gi, '').toUpperCase()}-${id.slice(-4)}`, detail: '' };
    });
    Object.entries(overrides).forEach(([k, v]) => { out[k] = Object.assign(out[k], v); });
    VETTING_CHECKS.forEach(c => {
      const o = out[c];
      if (!o.detail) o.detail = ({
        'Company registry': { Pass: 'Business registration verified', 'Review required': 'Registration renewal due', Flag: 'Ownership details need review', Fail: 'Business registration inactive' },
        'Tax status': { Pass: 'Tax compliance evidence is current', 'Review required': 'Tax evidence expires soon', Flag: 'Tax evidence not supplied', Fail: 'Tax compliance not verified' },
        'Supplier diversity': { Pass: 'Supplier diversity evidence on file', 'Review required': 'Evidence expires soon', Flag: 'Declaration requires review', Fail: 'No supplier diversity evidence' },
        Bank: { Pass: 'Bank letter matches entity', 'Review required': 'Bank letter older than 3 months', Flag: 'Account name mismatch', Fail: 'Bank account unverifiable' },
        Credit: { Pass: 'Low credit risk', 'Review required': 'Moderate credit risk', Flag: 'Adverse judgement listed', Fail: 'Business rescue / liquidation' },
        Fraud: { Pass: 'No fraud indicators', 'Review required': 'Address shared with another vendor', Flag: 'Fraud alert listed', Fail: 'Confirmed fraud listing' },
        Sanctions: { Pass: 'No sanctions match', 'Review required': 'Possible name match — verify', Flag: 'Partial match on watchlist', Fail: 'Sanctions list match' }
      })[c][o.status];
    });
    return out;
  }

  // ---- Supplier master ------------------------------------------------------
  // Valve vendors are hand-written so the demo story is reproducible.
  const S = [];
  const add = (o) => S.push(Object.assign({ rating: 4.0, avgLeadDays: 30, diversityLevel: 2, registeredSince: 2015, capabilities: {} }, o, { vetting: vetting(o.id, o.vetOverride || {}) }));

  add({ id: 'VND-1001', name: 'Highveld Valve & Flow Ltd', source: 'ERP registered', city: 'Vanderbijlpark', categories: ['valves'], rating: 4.6, avgLeadDays: 28, diversityLevel: 1, registeredSince: 2009, capabilities: { valveType: ['Gate', 'Globe', 'Check'], material: ['Carbon steel (WCB)', 'Stainless steel (CF8M)'], pressureClass: ['ASME 150', 'ASME 300', 'ASME 600'], certificates: ['EN 10204 3.1 + API 598 test', 'EN 10204 3.1'] }, vetOverride: { 'Company registry': { status: 'Pass' }, 'Tax status': { status: 'Pass' }, 'Supplier diversity': { status: 'Pass' }, Bank: { status: 'Pass' }, Credit: { status: 'Pass' }, Fraud: { status: 'Pass' }, Sanctions: { status: 'Pass' } } });
  add({ id: 'VND-1002', name: 'Northstar Process Equipment', source: 'ERP registered', city: 'Johannesburg', categories: ['valves', 'pumps'], rating: 4.3, avgLeadDays: 35, diversityLevel: 2, registeredSince: 2012, capabilities: { valveType: ['Gate', 'Ball', 'Globe'], material: ['Carbon steel (WCB)'], pressureClass: ['ASME 150', 'ASME 300'], certificates: ['EN 10204 3.1'] } });
  add({ id: 'VND-1003', name: 'Vaal Industrial Supplies', source: 'ERP registered', city: 'Germiston', categories: ['valves', 'ppe'], rating: 3.9, avgLeadDays: 21, diversityLevel: 3, registeredSince: 2017, capabilities: { valveType: ['Gate', 'Ball', 'Butterfly'], material: ['Carbon steel (WCB)', 'Cast iron'], pressureClass: ['ASME 150', 'ASME 300', 'PN16'], certificates: ['EN 10204 2.2', 'EN 10204 3.1'] }, vetOverride: { 'Company registry': { status: 'Pass' }, Fraud: { status: 'Pass' }, Sanctions: { status: 'Pass' }, Bank: { status: 'Pass' }, 'Tax status': { status: 'Pass' } } });
  add({ id: 'VND-1004', name: 'Ekurhuleni Flow Systems', source: 'B2B directory', city: 'Boksburg', categories: ['valves'], rating: 4.1, avgLeadDays: 30, diversityLevel: 1, registeredSince: 2019, capabilities: { valveType: ['Gate', 'Globe', 'Check'], material: ['Carbon steel (WCB)', 'Duplex'], pressureClass: ['ASME 300', 'ASME 600'], certificates: ['EN 10204 3.1 + API 598 test', 'EN 10204 3.1'] } });
  add({ id: 'VND-1005', name: 'Coastal Flow Control Ltd', source: 'B2B directory', city: 'Durban', categories: ['valves'], rating: 4.4, avgLeadDays: 42, diversityLevel: 2, registeredSince: 2011, capabilities: { valveType: ['Gate', 'Globe', 'Ball', 'Check'], material: ['Carbon steel (WCB)', 'Stainless steel (CF8M)', 'Duplex'], pressureClass: ['ASME 150', 'ASME 300', 'ASME 600'], certificates: ['EN 10204 3.1 + API 598 test'] }, vetOverride: { 'Supplier diversity': { status: 'Review required' }, 'Company registry': { status: 'Pass' }, 'Tax status': { status: 'Pass' }, Sanctions: { status: 'Pass' }, Fraud: { status: 'Pass' }, Bank: { status: 'Pass' }, Credit: { status: 'Pass' } } });
  add({ id: 'VND-1006', name: 'Mpumalanga Valve Services', source: 'ERP registered', city: 'Witbank', categories: ['valves'], rating: 4.0, avgLeadDays: 33, diversityLevel: 1, registeredSince: 2014, capabilities: { valveType: ['Gate', 'Check'], material: ['Carbon steel (WCB)'], pressureClass: ['ASME 150', 'ASME 300'], certificates: ['EN 10204 3.1'] } });
  add({ id: 'VND-1007', name: 'Gauteng Pipeline Components', source: 'B2B directory', city: 'Midrand', categories: ['valves'], rating: 3.7, avgLeadDays: 26, diversityLevel: 4, registeredSince: 2020, capabilities: { valveType: ['Gate', 'Ball'], material: ['Carbon steel (WCB)', 'Stainless steel (CF8M)'], pressureClass: ['ASME 150', 'ASME 300'], certificates: ['EN 10204 3.1'] } });
  add({ id: 'VND-1008', name: 'Karoo Engineering Traders', source: 'B2B directory', city: 'Kimberley', categories: ['valves', 'pumps'], rating: 3.5, avgLeadDays: 45, diversityLevel: 2, registeredSince: 2021, capabilities: { valveType: ['Gate', 'Globe'], material: ['Carbon steel (WCB)'], pressureClass: ['ASME 300'], certificates: ['EN 10204 2.2'] }, vetOverride: { Sanctions: { status: 'Fail' }, 'Company registry': { status: 'Pass' } } });
  add({ id: 'VND-1009', name: 'Cape Valve Distributors', source: 'B2B directory', city: 'Cape Town', categories: ['valves'], rating: 4.2, avgLeadDays: 38, diversityLevel: 2, registeredSince: 2010, capabilities: { valveType: ['Gate', 'Globe', 'Check', 'Butterfly'], material: ['Carbon steel (WCB)', 'Stainless steel (CF8M)'], pressureClass: ['ASME 150', 'ASME 300', 'ASME 600'], certificates: ['EN 10204 3.1 + API 598 test'] } });
  add({ id: 'VND-1010', name: 'Limpopo Industrial Valves', source: 'B2B directory', city: 'Polokwane', categories: ['valves'], rating: 3.8, avgLeadDays: 34, diversityLevel: 1, registeredSince: 2016, capabilities: { valveType: ['Gate'], material: ['Carbon steel (WCB)'], pressureClass: ['ASME 150', 'ASME 300'], certificates: ['EN 10204 3.1'] } });
  add({ id: 'VND-1011', name: 'Rand Precision Fittings', source: 'ERP registered', city: 'Johannesburg', categories: ['valves'], rating: 4.0, avgLeadDays: 18, diversityLevel: 2, registeredSince: 2013, capabilities: { valveType: ['Ball'], material: ['Stainless steel (CF8M)'], pressureClass: ['PN16', 'PN40'], certificates: ['EN 10204 2.2'] } });
  add({ id: 'VND-1012', name: 'Free State Cast Products', source: 'B2B directory', city: 'Welkom', categories: ['valves'], rating: 3.4, avgLeadDays: 40, diversityLevel: 3, registeredSince: 2018, capabilities: { valveType: ['Gate', 'Butterfly'], material: ['Cast iron'], pressureClass: ['PN16'], certificates: ['None'] } });

  // Generated vendors for the other categories.
  const P1 = ['Highveld', 'Vaal', 'Gauteng', 'Northstar', 'Rand', 'Mpumalanga', 'Bushveld', 'Orange River', 'Coastal', 'Summit', 'Ubuntu', 'Ikhwezi', 'Sizwe', 'Phoenix', 'Meridian'];
  const P2 = { pumps: ['Pump Solutions', 'Fluid Dynamics', 'Rotating Equipment', 'Pump & Motor'], ppe: ['Safety Supplies', 'Protective Wear', 'PPE Distributors', 'Workwear'], calibration: ['Calibration Labs', 'Metrology Services', 'Instrument Services'], scaffolding: ['Scaffolding', 'Access Solutions', 'Height Access'] };
  const CITIES = ['Johannesburg', 'Pretoria', 'Vereeniging', 'Germiston', 'Witbank', 'Durban', 'Boksburg', 'Kempton Park'];
  const counts = { pumps: 8, ppe: 11, calibration: 6, scaffolding: 7 };
  let n = 2001;
  Object.entries(counts).forEach(([cat, count]) => {
    for (let i = 0; i < count; i++) {
      const id = 'VND-' + (n++);
      const r = seeded(id);
      const opts = CATEGORIES[cat].fields.reduce((acc, f) => { acc[f.key] = f.options.filter(() => r() > 0.3); if (!acc[f.key].length) acc[f.key] = [f.options[0]]; return acc; }, {});
      add({
        id, name: `${P1[Math.floor(r() * P1.length)]} ${P2[cat][i % P2[cat].length]}${r() > 0.5 ? ' (Pty) Ltd' : ''}`,
        source: r() > 0.45 ? 'ERP registered' : 'B2B directory', city: CITIES[Math.floor(r() * CITIES.length)], categories: [cat],
        rating: Math.round((3.3 + r() * 1.5) * 10) / 10, avgLeadDays: 10 + Math.floor(r() * 40), diversityLevel: 1 + Math.floor(r() * 4), registeredSince: 2008 + Math.floor(r() * 15), capabilities: opts
      });
    }
  });
  S.forEach(s => { s.email = 'rfq@' + s.name.toLowerCase().replace(/\(pty\) ltd|cc/g, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '') + '.example'; });

  // ---- Market price references (Agent 4) -----------------------------------
  const PRICE_REFS = [
    { id: 'PR-V-001', category: 'valves', desc: 'Gate valve DN100 ASME 300 WCB flanged RF, 3.1 certs', attrs: { valveType: 'Gate', size: 'DN100', pressureClass: 'ASME 300', material: 'Carbon steel (WCB)' }, price: 10950, currency: 'ZAR', unit: 'each', date: '2026-08-14', source: 'Mock distributor catalogue A' },
    { id: 'PR-V-002', category: 'valves', desc: 'Gate valve DN100 ASME 300 WCB, API 600', attrs: { valveType: 'Gate', size: 'DN100', pressureClass: 'ASME 300', material: 'Carbon steel (WCB)' }, price: 612, currency: 'USD', unit: 'each', date: '2026-07-02', source: 'Mock B2B marketplace listing' },
    { id: 'PR-V-003', category: 'valves', desc: 'Gate valve DN100 ASME 150 WCB flanged', attrs: { valveType: 'Gate', size: 'DN100', pressureClass: 'ASME 150', material: 'Carbon steel (WCB)' }, price: 7900, currency: 'ZAR', unit: 'each', date: '2026-09-21', source: 'Mock distributor catalogue B' },
    { id: 'PR-V-004', category: 'valves', desc: 'Gate valve DN150 ASME 300 WCB flanged', attrs: { valveType: 'Gate', size: 'DN150', pressureClass: 'ASME 300', material: 'Carbon steel (WCB)' }, price: 17400, currency: 'ZAR', unit: 'each', date: '2026-05-30', source: 'Historical PO (mock ERP)' },
    { id: 'PR-V-005', category: 'valves', desc: 'Gate valve DN80 ASME 300 WCB flanged', attrs: { valveType: 'Gate', size: 'DN80', pressureClass: 'ASME 300', material: 'Carbon steel (WCB)' }, price: 8350, currency: 'ZAR', unit: 'each', date: '2026-10-05', source: 'Historical PO (mock ERP)' },
    { id: 'PR-V-006', category: 'valves', desc: 'Gate valve DN100 ASME 300 CF8M flanged', attrs: { valveType: 'Gate', size: 'DN100', pressureClass: 'ASME 300', material: 'Stainless steel (CF8M)' }, price: 19800, currency: 'ZAR', unit: 'each', date: '2026-04-18', source: 'Mock distributor catalogue A' },
    { id: 'PR-V-007', category: 'valves', desc: 'Gate valve DN100 class 300, box of 4', attrs: { valveType: 'Gate', size: 'DN100', pressureClass: 'ASME 300', material: 'Carbon steel (WCB)' }, price: 41200, currency: 'ZAR', unit: 'box of 4', date: '2026-06-11', source: 'Mock B2B marketplace listing' },
    { id: 'PR-V-008', category: 'valves', desc: 'Gate valve DN100 ASME 300 WCB (2023 tender)', attrs: { valveType: 'Gate', size: 'DN100', pressureClass: 'ASME 300', material: 'Carbon steel (WCB)' }, price: 8600, currency: 'ZAR', unit: 'each', date: '2023-03-09', source: 'Historical PO (mock ERP)' },
    { id: 'PR-V-009', category: 'valves', desc: 'Ball valve DN50 PN40 CF8M', attrs: { valveType: 'Ball', size: 'DN50', pressureClass: 'PN40', material: 'Stainless steel (CF8M)' }, price: 4200, currency: 'ZAR', unit: 'each', date: '2026-08-01', source: 'Mock distributor catalogue B' },
    { id: 'PR-P-001', category: 'pumps', desc: 'Centrifugal pump 50 m³/h 40 m, SS316, ATEX Zone 2', attrs: { pumpType: 'Centrifugal' }, price: 148000, currency: 'ZAR', unit: 'each', date: '2026-07-15', source: 'Mock distributor catalogue C' },
    { id: 'PR-P-002', category: 'pumps', desc: 'Centrifugal pump 100 m³/h 60 m, cast iron', attrs: { pumpType: 'Centrifugal' }, price: 9100, currency: 'USD', unit: 'each', date: '2026-06-20', source: 'Mock B2B marketplace listing' },
    { id: 'PR-P-003', category: 'pumps', desc: 'Positive displacement pump 25 m³/h', attrs: { pumpType: 'Positive displacement' }, price: 121500, currency: 'ZAR', unit: 'each', date: '2026-09-02', source: 'Historical PO (mock ERP)' },
    { id: 'PR-E-001', category: 'ppe', desc: 'FR coverall SANS 434, per unit', attrs: { itemType: 'Flame-retardant coveralls' }, price: 685, currency: 'ZAR', unit: 'each', date: '2026-09-10', source: 'Mock distributor catalogue D' },
    { id: 'PR-E-002', category: 'ppe', desc: 'FR coverall SANS 434, per unit', attrs: { itemType: 'Flame-retardant coveralls' }, price: 742, currency: 'ZAR', unit: 'each', date: '2026-10-01', source: 'Mock B2B marketplace listing' },
    { id: 'PR-E-003', category: 'ppe', desc: 'Safety boots ISO 20345 S3', attrs: { itemType: 'Safety boots' }, price: 890, currency: 'ZAR', unit: 'each', date: '2026-08-22', source: 'Historical PO (mock ERP)' },
    { id: 'PR-E-004', category: 'ppe', desc: 'Safety boots SANS 20345 S3', attrs: { itemType: 'Safety boots' }, price: 1040, currency: 'ZAR', unit: 'each', date: '2026-10-12', source: 'Mock distributor catalogue D' },
    { id: 'PR-C-001', category: 'calibration', desc: 'Pressure transmitter calibration, SANAS 17025, per instrument', attrs: { instruments: 'Pressure transmitters' }, price: 1150, currency: 'ZAR', unit: 'instrument', date: '2026-07-28', source: 'Mock service rate card A' },
    { id: 'PR-C-002', category: 'calibration', desc: 'On-site calibration, per instrument', attrs: { instruments: 'Mixed' }, price: 1380, currency: 'ZAR', unit: 'instrument', date: '2026-09-14', source: 'Historical PO (mock ERP)' },
    { id: 'PR-C-003', category: 'calibration', desc: 'Calibration day rate (technician)', attrs: {}, price: 9800, currency: 'ZAR', unit: 'day', date: '2026-06-01', source: 'Mock service rate card B' },
    { id: 'PR-S-001', category: 'scaffolding', desc: 'Scaffold erect/hire, 10–30 m, per week', attrs: { height: '10–30 m' }, price: 38500, currency: 'ZAR', unit: 'week', date: '2026-08-08', source: 'Mock service rate card C' },
    { id: 'PR-S-002', category: 'scaffolding', desc: 'Shutdown scaffold package, per week', attrs: {}, price: 44200, currency: 'ZAR', unit: 'week', date: '2026-10-20', source: 'Historical PO (mock ERP)' }
  ];

  // ---- Compliance documents requested in RFQs (Agent 3) --------------------
  const COMPLIANCE_DOCS = {
    common: ['Business registration certificate', 'Tax compliance evidence', 'Supplier diversity certificate or declaration', 'Bank confirmation letter (≤ 3 months)'],
    Product: ['Material test certificates / CoC', 'ISO 9001 certificate', 'Product data sheet'],
    Service: ['COIDA letter of good standing', 'Public liability insurance', 'SHEQ / HSE file', 'Competency certificates of personnel']
  };

  // ---- Vendor product catalogues (Agent 2 "catalogue") ---------------------
  const BASE_PRICE = { valves: 10950, pumps: 135000, ppe: 760, calibration: 1250, scaffolding: 40500, gaskets: 420 };
  const VALVE_F = { valveType: { Gate: 1, Globe: 1.25, Ball: 0.9, Butterfly: 0.6, Check: 0.85 }, material: { 'Carbon steel (WCB)': 1, 'Stainless steel (CF8M)': 1.8, 'Duplex': 2.6, 'Cast iron': 0.55 }, pressureClass: { 'ASME 150': 0.72, 'ASME 300': 1, 'ASME 600': 1.52, 'PN16': 0.65, 'PN40': 0.87 } };
  function catalogueFor(v) {
    const r = seeded(v.id + 'cat');
    const vf = 0.9 + r() * 0.25;
    const items = [];
    v.categories.forEach(cat => {
      const c = CATEGORIES[cat];
      if (cat === 'valves') {
        const caps = v.capabilities;
        (caps.valveType || ['Gate']).forEach(t => (caps.material || ['Carbon steel (WCB)']).forEach(m => (caps.pressureClass || ['ASME 300']).forEach(pc => ['DN50', 'DN100', 'DN150'].forEach(sz => {
          if (r() < 0.45) return;
          const price = BASE_PRICE.valves * vf * VALVE_F.valveType[t] * VALVE_F.material[m] * (VALVE_F.pressureClass[pc] || 1) * Math.pow(parseInt(sz.slice(2)) / 100, 1.3);
          items.push({ cat, specs: { valveType: t, size: sz, pressureClass: pc, material: m, endConnection: 'Flanged RF' }, name: `${t} valve ${sz} ${pc} ${m.replace(/ \(.+\)/, '')}`, price });
        }))));
      } else {
        const f1 = c.fields[0], f2 = c.fields[1];
        (v.capabilities[f1.key] || f1.options).forEach((a, i) => (v.capabilities[f2.key] || f2.options).slice(0, 3).forEach((b, j) => {
          items.push({ cat, specs: { [f1.key]: a, [f2.key]: b }, name: `${a} — ${b}`, price: BASE_PRICE[cat] * vf * (1 + i * 0.18 + j * 0.12) });
        }));
      }
    });
    return items.map((it, i) => Object.assign(it, {
      sku: `${v.id.replace('VND-', '')}-${String(i + 1).padStart(3, '0')}`, vendorId: v.id, vendorName: v.name, unit: CATEGORIES[it.cat].unit,
      price: Math.round(it.price / 10) * 10, leadDays: Math.max(3, Math.round(v.avgLeadDays * (0.6 + r() * 0.8))),
      stock: r() > 0.35 ? Math.floor(r() * 120) + 4 : 0
    }));
  }

  // ---- Simulated internet search results (Agents 2 & 4 fallback) -----------
  // Fictitious companies on reserved .example domains, clearly marked unverified.
  const WEB_VENDORS = {
    gaskets: [
      { name: 'SealTech Gaskets SA', city: 'Germiston', url: 'https://sealtech-gaskets.example/spiral-wound', snippet: 'Spiral wound gaskets ASME B16.20, 316L/graphite, ½"–48", class 150–2500. Same-day dispatch Gauteng.', matches: ['Spiral wound', '316L / graphite', '316L / PTFE'] },
      { name: 'Flexi-Seal Industrial (Pty) Ltd', city: 'Vereeniging', url: 'https://flexiseal-industrial.example/products', snippet: 'Industrial sealing solutions for petrochemical plants. Spiral wound, RTJ and kammprofile gaskets.', matches: ['Spiral wound', 'Ring-type joint (RTJ)', '316L / graphite', 'Soft iron (RTJ)'] },
      { name: 'Highveld Sealing Solutions', city: 'Witbank', url: 'https://hv-sealing.example', snippet: 'Gaskets, gland packing and mechanical seals. Maintenance support for industrial facilities.', matches: ['Spiral wound', 'Compressed fibre sheet', '316L / graphite'] },
      { name: 'Durban Flange & Gasket Co.', city: 'Durban', url: 'https://dbn-flange-gasket.example/catalogue', snippet: 'Stockists of ASME B16.20 spiral wound and RTJ gaskets; export packing; ISO 9001.', matches: ['Spiral wound', 'Ring-type joint (RTJ)', 'Soft iron (RTJ)', '316L / graphite'] },
      { name: 'GasketDirect Online', city: 'Cape Town', url: 'https://gasketdirect.example/shop', snippet: 'Online gasket shop — buy spiral wound gaskets with card payment. Retail quantities.', matches: ['Spiral wound', '316L / PTFE'] },
      { name: 'Ubuntu Industrial Seals', city: 'Boksburg', url: 'https://ubuntu-seals.example', snippet: 'Supplier of compressed fibre and spiral wound gaskets to manufacturing and energy customers.', matches: ['Spiral wound', 'Compressed fibre sheet', '316L / graphite'] }
    ],
    _generic: [
      { name: 'Industrial Supply Hub', city: 'Johannesburg', url: 'https://industrial-supply-hub.example', snippet: 'General industrial supplies distributor — wide range, national delivery.', matches: [] },
      { name: 'Petrochem Parts Direct', city: 'Johannesburg', url: 'https://petrochem-parts.example', snippet: 'Spares for industrial plants. Quotes within 24 hours.', matches: [] },
      { name: 'TradeLink Procurement Services', city: 'Pretoria', url: 'https://tradelink-procure.example', snippet: 'Sourcing agent for hard-to-find industrial items.', matches: [] }
    ]
  };
  const WEB_PRICES = [
    { id: 'WEB-G-001', category: 'gaskets', desc: 'Spiral wound gasket DN100 ASME 300 316L/graphite, inner+outer ring', attrs: { gasketType: 'Spiral wound', size: 'DN100', pressureClass: 'ASME 300', material: '316L / graphite' }, price: 395, currency: 'ZAR', unit: 'each', date: '2026-10-28', source: 'sealtech-gaskets.example (web listing)' },
    { id: 'WEB-G-002', category: 'gaskets', desc: 'SWG 4" class 300 SS316L/graphite', attrs: { gasketType: 'Spiral wound', size: 'DN100', pressureClass: 'ASME 300', material: '316L / graphite' }, price: 24.5, currency: 'USD', unit: 'each', date: '2026-09-30', source: 'Global B2B marketplace (web listing)' },
    { id: 'WEB-G-003', category: 'gaskets', desc: 'Spiral wound DN100 class 300 316L/graphite — pack of 10', attrs: { gasketType: 'Spiral wound', size: 'DN100', pressureClass: 'ASME 300', material: '316L / graphite' }, price: 4150, currency: 'ZAR', unit: 'box of 10', date: '2026-11-02', source: 'gasketdirect.example (web shop)' },
    { id: 'WEB-G-004', category: 'gaskets', desc: 'Spiral wound DN150 class 300 316L/graphite', attrs: { gasketType: 'Spiral wound', size: 'DN150', pressureClass: 'ASME 300', material: '316L / graphite' }, price: 610, currency: 'ZAR', unit: 'each', date: '2026-08-19', source: 'flexiseal-industrial.example (price list PDF)' },
    { id: 'WEB-G-005', category: 'gaskets', desc: 'RTJ R-37 soft iron (4" class 300)', attrs: { gasketType: 'Ring-type joint (RTJ)', size: 'DN100', pressureClass: 'ASME 300', material: 'Soft iron (RTJ)' }, price: 520, currency: 'ZAR', unit: 'each', date: '2026-10-05', source: 'dbn-flange-gasket.example (web catalogue)' }
  ];

  // ---- Budgets (defaults the Admin can change) -----------------------------
  const DEFAULT_BUDGET = {
    fy: 'FY2027', period: 'Jul 2026 – Jun 2027', window: ['2026-07-01', '2027-07-01'], currency: 'ZAR', total: 25000000, threshold: 80,
    lines: { valves: 6000000, pumps: 7500000, ppe: 2500000, calibration: 1500000, scaffolding: 5000000, gaskets: 500000 }
  };

  global.MockData = { SITES, VETTING_CHECKS, USD_ZAR, CATEGORIES, COMMON_FIELDS, SUPPLIERS: S, PRICE_REFS, COMPLIANCE_DOCS, catalogueFor, WEB_VENDORS, WEB_PRICES, DEFAULT_BUDGET, seeded };
})(window);
