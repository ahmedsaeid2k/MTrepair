/* ============================================================
   Unified Enterprise Vector Icon Engine (Zero External Dependencies)
   ============================================================ */
const SVG_ICONS = {
  dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  maintenance: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  pos: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/>',
  inventory: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  barcode: '<path d="M3 5v14"/><path d="M8 5v14"/><path d="M12 5v14"/><path d="M17 5v14"/><path d="M21 5v14"/>',
  cashdrawer: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  daily: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/><path d="M6 6h10"/><path d="M6 10h10"/>',
  invoices: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  finance: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>',
  cameras: '<path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2"/>',
  audit: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 3-9.5 9.5"/><path d="m15.5 7.5 3 3L21 8"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  arrowRight: '<path d="m12 5 7 7-7 7"/><path d="M5 12h14"/>',
  arrowDown: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  arrowUp: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  trendUp: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  trendDown: '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/>',
  logo: '<rect width="18" height="18" x="3" y="3" rx="3"/><path d="M3 9h18"/><path d="M9 21V9"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/>',
  refresh: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  tag: '<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><circle cx="7" cy="7" r="1"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
  fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 8 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  tool: '<path d="m14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  laptop: '<rect width="18" height="12" x="3" y="4" rx="2"/><line x1="2" y1="20" x2="22" y2="20"/>',
  headphones: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  dollar: '<line x1="12" y1="2" x2="12" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  creditCard: '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
  store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-5l-4-4h-4v10Z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  externalLink: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
  play: '<polygon points="5 3 19 12 5 21 5 3"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
  checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  alertTriangle: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  sidebar: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  cloudOff: '<path d="m2 2 20 20"/><path d="M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193"/><path d="M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07"/>',
  wifi: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>',
  wifiOff: '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  smartphone: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
  unlock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  shieldCheck: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  shieldAlert: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>'
};

function getSvgIcon(name, size=16, extraClass=''){
  const path = SVG_ICONS[name] || SVG_ICONS.dashboard;
  const cls = extraClass ? ` ${extraClass}` : '';
  return `<svg class="ui-icon ui-icon-${name}${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;">${path}</svg>`;
}

/* ============================================================
   Precision Financial Rounding Utilities [F4]
   round2: standard currency / UI rounding (2 decimals)
   round4: unit cost / weighted average inventory cost (4 decimals)
   ============================================================ */
function round2(num) {
  const n = Number(num || 0);
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  const r = (sign * Math.round((Math.abs(n) + Number.EPSILON) * 100)) / 100;
  return r === 0 ? 0 : r;
}
function round4(num) {
  const n = Number(num || 0);
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  const r = (sign * Math.round((Math.abs(n) + Number.EPSILON) * 10000)) / 10000;
  return r === 0 ? 0 : r;
}
if (typeof window !== 'undefined') {
  window.round2 = round2;
  window.round4 = round4;
}

/* ============================================================
   Unified Financial Document Calculation Engine (VAT & Totals) [F3]
   Supports tax-inclusive and tax-exclusive calculations, discounts,
   and rounding to 2 decimal places.
   ============================================================ */
function computeDocTotals(opts = {}) {
  const items = Array.isArray(opts.items) ? opts.items : [];
  const discount = Math.max(0, Number(opts.discount || 0) || 0);
  const taxPercent = Math.max(0, Number(opts.taxPercent || 0) || 0);
  const isTaxInclusive = Boolean(opts.isTaxInclusive);

  let subtotal = 0;
  items.forEach(it => {
    if (!it || typeof it !== 'object') return;
    const qty = Math.max(0, Number(it.Qty != null ? it.Qty : (it.qty != null ? it.qty : 1)) || 0);
    const price = Math.max(0, Number(it.Price != null ? it.Price : (it.price != null ? it.price : 0)) || 0);
    subtotal += Math.round(qty * price * 100) / 100;
  });
  subtotal = Math.round(subtotal * 100) / 100;

  const effectiveDiscount = Math.min(subtotal, discount);
  const discountedBase = Math.round((subtotal - effectiveDiscount) * 100) / 100;

  const tRate = taxPercent / 100;
  let netAmount = 0;
  let taxAmount = 0;
  let total = 0;

  if (tRate > 0) {
    if (isTaxInclusive) {
      netAmount = Math.round((discountedBase / (1 + tRate)) * 100) / 100;
      taxAmount = Math.round((discountedBase - netAmount) * 100) / 100;
      total = discountedBase;
    } else {
      netAmount = discountedBase;
      taxAmount = Math.round((discountedBase * tRate) * 100) / 100;
      total = Math.round((discountedBase + taxAmount) * 100) / 100;
    }
  } else {
    netAmount = discountedBase;
    taxAmount = 0;
    total = discountedBase;
  }

  return {
    subtotal,
    discount: effectiveDiscount,
    discountedBase,
    taxPercent,
    isTaxInclusive,
    netAmount,
    taxAmount,
    total
  };
}
if (typeof window !== 'undefined') window.computeDocTotals = computeDocTotals;

/* ---- Toast Notification Utility ---- */
function showToast(msg, type='info', duration=2800){
  const container = document.getElementById('toastContainer');
  if(!container) return;
  
  const msgText = String(msg ?? '');
  // Prevent duplicate consecutive toasts with EXACT same message (avoid substring suppression)
  const existing = container.querySelectorAll('.toast');
  for(const ex of existing){
    if(ex.dataset && ex.dataset.toastMsg === msgText){
      return; // Already showing this exact toast
    }
  }

  // Limit max visible toasts to 3
  if(existing.length >= 3){
    existing[0].remove();
  }

  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.dataset.toastMsg = msgText;
  t.style.cursor = 'pointer';
  t.title = 'انقر للإغلاق السريع';
  const safeMsg = typeof escapeHtml === 'function'
    ? escapeHtml(msgText)
    : msgText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  const iconMarkup = type === 'success' ? getSvgIcon('check', 16) : (type === 'error' ? getSvgIcon('alert', 16) : getSvgIcon('search', 16));
  t.innerHTML = `<span style="display:inline-flex;align-items:center;">${iconMarkup}</span><span>${safeMsg}</span><span style="margin-right:auto;font-size:14px;opacity:0.6;margin-left:4px;line-height:1;">&times;</span>`;
  
  t.onclick = ()=>{ t.remove(); };

  container.appendChild(t);
  setTimeout(()=>{
    if(t.parentNode){
      t.style.opacity = '0';
      t.style.transform = 'translateY(10px)';
      t.style.transition = 'all 0.2s ease';
      setTimeout(()=>t.remove(), 200);
    }
  }, duration);
}

/* ---- Customer Data Extraction, Titles & Phone Recovery Engine ---- */
const CUSTOMER_TITLES = ['أستاذ', 'أستاذة', 'مهندس', 'مهندسة', 'دكتور', 'دكتورة', 'حاج', 'حاجة', 'شيخ', 'سيد', 'سيدة'];

function cleanRestName(str){
  return String(str || '').replace(/^[\/\:\-\\\.\s]+/, '').trim();
}

function parseCustomerTitleAndName(rawStr){
  if(!rawStr || typeof rawStr !== 'string') return { title: '', name: '' };
  let str = rawStr.replace(/["'`]/g, '').trim();
  if(!str) return { title: '', name: '' };

  function isFemaleName(namePart){
    const firstWord = (namePart.split(/\s+/)[0] || '').trim();
    if(!firstWord) return false;
    if(firstWord.length >= 4 && /[ةه]$/.test(firstWord)) return true;
    const knownFemale = ['سلمى', 'سلمي', 'الاء', 'آلاء', 'مريم', 'منى', 'مني', 'هدى', 'هدي', 'لبنى', 'لبني', 'ضحى', 'ضحي', 'نهى', 'نهي', 'ياسمين', 'رنا', 'مي', 'دينا', 'سما', 'إيمان', 'ايمان', 'أمل', 'امل', 'هاجر', 'حنان', 'آية', 'اية', 'أسماء', 'اسماء', 'إسراء', 'اسراء', 'رحاب', 'جهاد', 'خلود', 'سعاد', 'زينب', 'عبير', 'ريهام', 'روان', 'شروق', 'نور', 'نورهان', 'مروة', 'سارة', 'شيماء', 'دعاء', 'سحر', 'سمر', 'وفاء', 'سناء', 'نجلاء', 'صفاء', 'هناء', 'جيهان', 'سوزان', 'نيفين', 'رشا', 'بسمة', 'بسمه', 'شيرين', 'أميرة', 'اميرة', 'إلهام', 'الهام', 'يارا', 'حبيبة', 'حبيبه', 'فريدة', 'فريده', 'ملك', 'جنى', 'جني', 'شمس', 'رضوى', 'رضوي'];
    return knownFemale.includes(firstWord);
  }

  // 1. Doctor: دكتور / دكتورة / د. / د/ / د 
  const docMatch = str.match(/^([أا]?د(?:كتور[ةه]?|[\.\/\:\-\\]|\s+))\s*(.+)$/i);
  if(docMatch && docMatch[2] && docMatch[2].trim()){
    const rawPfx = docMatch[1].trim();
    const rest = cleanRestName(docMatch[2]);
    const title = (/دكتور[ةه]/i.test(rawPfx) || isFemaleName(rest)) ? 'دكتورة' : 'دكتور';
    return { title: title, name: rest };
  }

  // 2. Engineer: مهندس / مهندسة / م. / م/ / م 
  const engMatch = str.match(/^(مهندس[ةه]?|م[\.\/\:\-\\]|م\s+)\s*(.+)$/i);
  if(engMatch && engMatch[2] && engMatch[2].trim()){
    const rawPfx = engMatch[1].trim();
    const rest = cleanRestName(engMatch[2]);
    const title = (/مهندس[ةه]/i.test(rawPfx) || isFemaleName(rest)) ? 'مهندسة' : 'مهندس';
    return { title: title, name: rest };
  }

  // 3. Teacher / Mr / Ms: أستاذ / استاذ / أستاذة / استاذة / ا/ / أ/ / ا. / أ. / ا  / أ 
  const ostazMatch = str.match(/^([أإا]ستاذ[ةه]?|[أإا][\.\/\:\-\\]|[أإا]\s+)\s*(.+)$/i);
  if(ostazMatch && ostazMatch[2] && ostazMatch[2].trim()){
    const rawPfx = ostazMatch[1].trim();
    const rest = cleanRestName(ostazMatch[2]);
    const title = (/[أإا]ستاذ[ةه]/i.test(rawPfx) || isFemaleName(rest)) ? 'أستاذة' : 'أستاذ';
    return { title: title, name: rest };
  }

  // 4. Hajj: حاج / حاجة / الحاج / الحاجة
  const hajjMatch = str.match(/^((?:ال)?حاج[ةه]?(?:\s*[\/\:\-\\\.]\s*|\s+))\s*(.+)$/i);
  if(hajjMatch && hajjMatch[2] && hajjMatch[2].trim()){
    const rawPfx = hajjMatch[1].trim();
    const rest = cleanRestName(hajjMatch[2]);
    const title = (/حاج[ةه]/i.test(rawPfx) || isFemaleName(rest)) ? 'حاجة' : 'حاج';
    return { title: title, name: rest };
  }

  // 5. Sheikh: شيخ / الشيخ
  const sheikhMatch = str.match(/^((?:ال)?شيخ(?:\s*[\/\:\-\\\.]\s*|\s+))\s*(.+)$/i);
  if(sheikhMatch && sheikhMatch[2] && sheikhMatch[2].trim()){
    return { title: 'شيخ', name: cleanRestName(sheikhMatch[2]) };
  }

  // 6. Madam / Mrs / Miss: مدام / سيدة / السيدة / آنسة / انسة
  const madamMatch = str.match(/^(مدام|ال?سيد[ةه]|آنس[ةه]|انس[ةه])(?:\s*[\/\:\-\\\.]\s*|\s+)\s*(.+)$/i);
  if(madamMatch && madamMatch[2] && madamMatch[2].trim()){
    return { title: 'سيدة', name: cleanRestName(madamMatch[2]) };
  }

  // 7. Sayed / Mr: السيد / سيد (Only with delimiter or "السيد ")
  const sayedMatch = str.match(/^(السيد[ةه]?(?:\s*[\/\:\-\\\.]\s*|\s+)|سيد[ةه]?\s*[\/\:\-\\\.]\s*)\s*(.+)$/i);
  if(sayedMatch && sayedMatch[2] && sayedMatch[2].trim()){
    const rawPfx = sayedMatch[1].trim();
    const rest = cleanRestName(sayedMatch[2]);
    const title = (/سيد[ةه]/i.test(rawPfx) || isFemaleName(rest)) ? 'سيدة' : 'سيد';
    return { title: title, name: rest };
  }

  return { title: '', name: str };
}

function extractCustomerName(obj){
  if(!obj) return '';
  if(typeof obj !== 'object'){
    const parsed = parseCustomerTitleAndName(String(obj));
    return parsed.name || String(obj).trim();
  }
  const val = obj.CustomerName ?? obj.customerName ?? obj.Name ?? obj.name ?? obj.clientName ?? obj.ClientName ??
              obj['الاسم'] ?? obj['اسم العميل'] ?? obj['العميل'] ??
              (obj.customer ? (obj.customer.name ?? obj.customer.Name ?? obj.customer.CustomerName) : '') ?? '';
  const str = String(val).replace(/["']/g, '').trim();
  const parsed = parseCustomerTitleAndName(str);
  return parsed.name || str;
}

function getLevenshteinDistance(a, b){
  if(a === b) return 0;
  const la = a.length, lb = b.length;
  if(!la) return lb;
  if(!lb) return la;
  const d = [];
  for(let i=0; i<=la; i++){ d[i] = [i]; }
  for(let j=0; j<=lb; j++){ d[0][j] = j; }
  for(let i=1; i<=la; i++){
    for(let j=1; j<=lb; j++){
      const cost = a[i-1] === b[j-1] ? 0 : 1;
      d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + cost);
    }
  }
  return d[la][lb];
}

function normalizeCustomerSearchName(str){
  if(!str) return '';
  let s = String(str).trim().toLowerCase();
  s = s.replace(/[\u064B-\u065F]/g, ''); // Remove Arabic diacritics / tashkeel
  s = s.replace(/[أإآء]/g, 'ا');
  s = s.replace(/ة/g, 'ه');
  s = s.replace(/ى/g, 'ي');
  // Normalize common phonetic twin typos in Egyptian/Arabic names:
  s = s.replace(/ض/g, 'ص'); // مضطفي <-> مصطفي
  s = s.replace(/ظ/g, 'ز');
  s = s.replace(/ذ/g, 'ز');
  s = s.replace(/عبد\s+/g, 'عبد');
  s = s.replace(/ابو\s+/g, 'ابو');
  // Strip common titles
  s = s.replace(/^(دكتور|دكتورة|د\.|أستاذ|استاذ|أستاذة|استاذة|أ\.|ا\.|مهندس|مهندسة|م\.|سيدة|مدام|الحاج|حاج|شيخ|سيد)\s*[\/:-]?\s*/g, '');
  // Normalize punctuation and spacing
  s = s.replace(/[ـ\-_/\\.,:;]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

function isCustomerPhoneValid(p){
  if(!p) return false;
  const s = String(p).trim();
  return s.length >= 7 && s !== '0000000000' && s !== '00000' && s !== 'undefined' && s !== 'null';
}

function _getRawCustomerNameField(c){
  if(!c || typeof c !== 'object') return '';
  return String(
    c.name ?? c.Name ?? c.CustomerName ?? c.customerName ?? c.clientName ?? c.ClientName ??
    c['الاسم'] ?? c['اسم العميل'] ?? c['العميل'] ??
    (c.customer ? (c.customer.name ?? c.customer.Name ?? c.customer.CustomerName) : '') ?? ''
  ).trim();
}

function _getRawCustomerPhoneField(c){
  if(!c || typeof c !== 'object') return '';
  let val = c.phone ?? c.Phone ?? c.CustomerPhone ?? c.customerPhone ?? c.mobile ?? c.Mobile ??
            c.clientPhone ?? c.ClientPhone ?? c.Tel ?? c.tel ??
            c['الهاتف'] ?? c['رقم الهاتف'] ?? c['هاتف'] ?? c['الموبايل'] ?? c['موبايل'] ??
            (c.customer ? (c.customer.phone ?? c.customer.Phone ?? c.customer.CustomerPhone) : '') ?? '';
  let s = (typeof toEngDigits === 'function' ? toEngDigits(val) : String(val)).replace(/["']/g, '').trim();
  if(s.length === 10 && /^[1][0125]\d{8}$/.test(s)) s = '0' + s;
  return isCustomerPhoneValid(s) ? s : '';
}

function _getRawCustomerTitleField(c){
  if(!c || typeof c !== 'object') return '';
  return String(
    c.title ?? c.Title ?? c.CustomerTitle ?? c.customerTitle ??
    c['اللقب'] ?? c['صفة'] ?? c['صفة العميل'] ??
    (c.customer ? (c.customer.title ?? c.customer.Title ?? c.customer.CustomerTitle) : '') ?? ''
  ).replace(/["'`]/g, '').trim();
}

function findCustomerInDirectory(rawName){
  if(!rawName || typeof rawName !== 'string') return null;
  if(typeof state === 'undefined' || !state || !Array.isArray(state.customers) || !state.customers.length) return null;

  const clean = normalizeCustomerSearchName(rawName);
  if(!clean || clean === 'عميل' || clean === 'زبون') return null;

  const list = state.customers;
  const rawTrimmed = rawName.trim().toLowerCase();

  const matches = [];

  for(let i=0; i<list.length; i++){
    const c = list[i];
    if(!c) continue;
    const rawCName = _getRawCustomerNameField(c);
    const cn = rawCName.toLowerCase();
    const cNorm = normalizeCustomerSearchName(rawCName);
    const cTitle = _getRawCustomerTitleField(c);
    const combinedNorm = normalizeCustomerSearchName((cTitle ? cTitle + ' ' : '') + rawCName);

    let score = 0;
    if(cn && cn === rawTrimmed) { score = 100; }
    else if(cNorm && cNorm === clean) { score = 90; }
    else if(combinedNorm && combinedNorm === clean) { score = 85; }
    // Disabled automatic Levenshtein <= 1 fuzzy matching to prevent merging distinct Arabic customer names

    if(score > 0){
      matches.push({ c, score });
    }
  }

  if(!matches.length) return null;

  // Prioritize candidates with a valid phone number
  matches.sort((a, b) => {
    const aHasPhone = !!_getRawCustomerPhoneField(a.c);
    const bHasPhone = !!_getRawCustomerPhoneField(b.c);
    if(aHasPhone && !bHasPhone) return -1;
    if(!aHasPhone && bHasPhone) return 1;
    return b.score - a.score;
  });

  // Pure lookup: do not mutate shared state.customers objects during read
  return matches[0].c;
}

function deduplicateCustomerDirectory(){
  if(typeof state === 'undefined' || !state || !Array.isArray(state.customers) || state.customers.length === 0) return 0;
  const oldLen = state.customers.length;
  const mergedMap = new Map();

  state.customers.forEach(c => {
    if(!c || typeof c !== 'object') return;
    const rawNameField = _getRawCustomerNameField(c);
    const parsed = (typeof parseCustomerTitleAndName === 'function') ? parseCustomerTitleAndName(rawNameField) : { title: '', name: rawNameField };
    const rawName = (parsed.name || rawNameField || '').trim();
    const phone = _getRawCustomerPhoneField(c);
    const title = (_getRawCustomerTitleField(c) || parsed.title || '').trim();
    const email = String(c.email ?? c.Email ?? c.CustomerEmail ?? c.customerEmail ?? '').trim();
    const taxNumber = String(c.taxNumber ?? c.TaxNumber ?? '').trim();
    const address = String(c.address ?? c.Address ?? '').trim();

    if(!rawName || rawName === 'عميل' || rawName === 'زبون') return;

    const normName = normalizeCustomerSearchName(rawName);
    const key = isCustomerPhoneValid(phone) ? ('p_' + phone) : ('n_' + normName);

    if(!mergedMap.has(key)){
      // Preserve ALL custom & ERP fields (ID, Debt, CreditLimit, Notes, etc.)
      mergedMap.set(key, { ...c, title, name: rawName, phone, email, taxNumber, address });
    } else {
      const existing = mergedMap.get(key);
      // Merge missing fields while preserving existing ID, Debt, CreditLimit, Notes, etc.
      Object.keys(c).forEach(k => {
        if (existing[k] == null || existing[k] === '') {
          existing[k] = c[k];
        }
      });
      if(!existing.phone && phone) existing.phone = phone;
      if(!existing.title && title) existing.title = title;
      if(!existing.email && email) existing.email = email;
      if(!existing.taxNumber && taxNumber) existing.taxNumber = taxNumber;
      if(!existing.address && address) existing.address = address;
      const existingDebt = Number(existing.Debt != null ? existing.Debt : (existing.debt || 0)) || 0;
      const candDebt = Number(c.Debt != null ? c.Debt : (c.debt || 0)) || 0;
      if (candDebt > existingDebt) {
        existing.Debt = candDebt;
        existing.debt = candDebt;
      }

      // Prefer canonical spelling without typos
      if(existing.name.includes('مضط') && !rawName.includes('مضط')){
        existing.name = rawName;
      } else if(rawName.length >= existing.name.length && !rawName.includes('طط') && !rawName.includes('مضط')){
        existing.name = rawName;
      }
    }
  });

  const entries = Array.from(mergedMap.values());
  const finalCustomers = [];
  const handledEmpty = new Set();

  const withPhone = entries.filter(c => isCustomerPhoneValid(c.phone));
  const withoutPhone = entries.filter(c => !isCustomerPhoneValid(c.phone));

  withPhone.forEach(wp => {
    const wpNorm = normalizeCustomerSearchName(wp.name);
    withoutPhone.forEach(np => {
      if (handledEmpty.has(np)) return;
      const npNorm = normalizeCustomerSearchName(np.name);
      // Exact normalized name match ONLY (no Levenshtein fuzzy auto-merge)
      if(npNorm && wpNorm && npNorm === wpNorm){
        Object.keys(np).forEach(k => {
          if (wp[k] == null || wp[k] === '') wp[k] = np[k];
        });
        if(!wp.title && np.title) wp.title = np.title;
        if(!wp.email && np.email) wp.email = np.email;
        if(!wp.address && np.address) wp.address = np.address;
        if(!wp.taxNumber && np.taxNumber) wp.taxNumber = np.taxNumber;
        const wpDebt = Number(wp.Debt != null ? wp.Debt : (wp.debt || 0)) || 0;
        const npDebt = Number(np.Debt != null ? np.Debt : (np.debt || 0)) || 0;
        if (npDebt > wpDebt) { wp.Debt = npDebt; wp.debt = npDebt; }
        handledEmpty.add(np);
      }
    });
    finalCustomers.push(wp);
  });

  withoutPhone.forEach(np => {
    if(!handledEmpty.has(np)){
      finalCustomers.push(np);
    }
  });

  state.customers = finalCustomers;
  setCache('customers', state.customers);
  const removed = Math.max(0, oldLen - finalCustomers.length);
  if(removed > 0){
    console.info(`Deduplicated customers: removed ${removed} duplicates, now ${finalCustomers.length} unique customers.`);
  }
  return removed;
}

function extractCustomerTitle(obj){
  if(!obj) return '';
  if(typeof obj === 'string'){
    const trimmed = obj.replace(/["'`]/g, '').trim();
    if(CUSTOMER_TITLES.includes(trimmed)) return trimmed;
    const parsed = parseCustomerTitleAndName(trimmed);
    return parsed.title || '';
  }
  if(typeof obj !== 'object') return '';

  // 1. Explicit property on object
  let val = obj.CustomerTitle ?? obj.customerTitle ?? obj.Title ?? obj.title ??
            obj['اللقب'] ?? obj['صفة'] ?? obj['صفة العميل'] ??
            (obj.customer ? (obj.customer.title ?? obj.customer.Title ?? obj.customer.CustomerTitle) : '') ?? '';
  val = String(val).replace(/["'`]/g, '').trim();
  if(val && CUSTOMER_TITLES.includes(val)) return val;

  // 2. Extract embedded prefix from customer name
  const rawName = obj.CustomerName ?? obj.customerName ?? obj.Name ?? obj.name ?? obj.clientName ?? obj.ClientName ??
                  obj['الاسم'] ?? obj['اسم العميل'] ?? obj['العميل'] ??
                  (obj.customer ? (obj.customer.name ?? obj.customer.Name ?? obj.customer.CustomerName) : '') ?? '';
  if(rawName && typeof rawName === 'string'){
    const parsed = parseCustomerTitleAndName(rawName);
    if(parsed.title) return parsed.title;
  }

  // 3. Fallback: Cross-reference with state.customers directory
  if(typeof findCustomerInDirectory === 'function' && rawName){
    const matched = findCustomerInDirectory(rawName);
    if(matched){
      const t = (_getRawCustomerTitleField(matched) || '').trim();
      if(t && CUSTOMER_TITLES.includes(t)) return t;
    }
  }

  return val;
}

function extractCustomerPhone(obj){
  if(!obj) return '';
  if(typeof obj === 'string'){
    let s = (typeof toEngDigits === 'function' ? toEngDigits(obj) : String(obj)).replace(/["']/g, '').trim();
    if(s.length === 10 && /^[1][0125]\d{8}$/.test(s)) s = '0' + s;
    return isCustomerPhoneValid(s) ? s : '';
  }
  if(typeof obj !== 'object') return '';
  const directPhone = _getRawCustomerPhoneField(obj);
  if(directPhone){
    return directPhone;
  }

  // Fallback 1: Cross-reference with state.customers directory by customer name
  const rawName = _getRawCustomerNameField(obj);
  if(rawName && typeof findCustomerInDirectory === 'function'){
    const matched = findCustomerInDirectory(rawName);
    if(matched){
      const p = _getRawCustomerPhoneField(matched);
      if(p){
        if(obj.customer && typeof obj.customer === 'object') obj.customer.phone = p;
        if(obj.CustomerPhone !== undefined) obj.CustomerPhone = p;
        return p;
      }
    }
  }

  // Fallback 2: Cross-reference across state.receipts, state.sales, state.invoices, state.quotations
  if(rawName && typeof state !== 'undefined' && state){
    const targetNorm = normalizeCustomerSearchName(rawName);
    if(targetNorm && targetNorm !== 'عميل' && targetNorm !== 'زبون'){
      const pools = [state.receipts, state.sales, state.invoices, state.quotations];
      for(const pool of pools){
        if(!Array.isArray(pool)) continue;
        for(let i = 0; i < pool.length; i++){
          const item = pool[i];
          if(!item || item === obj) continue;
          const itemPh = _getRawCustomerPhoneField(item);
          if(!itemPh) continue;
          const itemNorm = normalizeCustomerSearchName(_getRawCustomerNameField(item));
          if(itemNorm && itemNorm === targetNorm){
            if(obj.customer && typeof obj.customer === 'object') obj.customer.phone = itemPh;
            if(obj.CustomerPhone !== undefined) obj.CustomerPhone = itemPh;
            return itemPh;
          }
        }
      }
    }
  }

  return '';
}

function formatCustomerFullName(objOrName, optTitle){
  if(typeof objOrName === 'string'){
    const parsed = parseCustomerTitleAndName(objOrName);
    const title = ((optTitle != null ? optTitle : parsed.title) || '').trim();
    const name = (parsed.name || objOrName).trim();
    return title ? `${title} / ${name}` : name;
  }
  const name = extractCustomerName(objOrName) || 'عميل';
  const title = (optTitle != null ? optTitle : extractCustomerTitle(objOrName)).trim();
  return title ? `${title} / ${name}` : name;
}

function extractCustomerEmail(obj){
  if(!obj || typeof obj !== 'object') return '';
  const val = obj.CustomerEmail ?? obj.customerEmail ?? obj.Email ?? obj.email ?? obj['البريد'] ?? obj['الإيميل'] ??
              (obj.customer ? (obj.customer.email ?? obj.customer.Email) : '') ?? '';
  return String(val).replace(/["']/g, '').trim();
}

/* Safe customer normalizer - links receipts to Customer Directory & heals typos */
let _lastSilentPhoneSyncTime = 0;
function recoverAndSyncAllCustomerPhones(verbose = false, forceRun = false){
  const now = Date.now();
  const hasMissingPhones = Array.isArray(state.receipts) && state.receipts.some(r => r && !isCustomerPhoneValid(_getRawCustomerPhoneField(r)));
  if(!verbose && !forceRun && !hasMissingPhones && (now - _lastSilentPhoneSyncTime < 15000)){
    return { recoveredCount: 0, namesSynced: 0, totalCustomers: (state.customers || []).length };
  }
  if(!verbose) _lastSilentPhoneSyncTime = now;

  // Harvest any customer (name, phone) pairs from receipts, sales, invoices, and quotations into state.customers first
  if(!Array.isArray(state.customers)) state.customers = [];
  const harvestPools = [state.receipts, state.sales, state.invoices, state.quotations];
  harvestPools.forEach(pool => {
    if(!Array.isArray(pool)) return;
    pool.forEach(item => {
      if(!item) return;
      const ph = _getRawCustomerPhoneField(item);
      if(!ph) return;
      const nm = extractCustomerName(item);
      if(!nm || nm === 'عميل' || nm === 'زبون') return;
      const tl = extractCustomerTitle(item);
      const em = extractCustomerEmail(item);
      state.customers.push({ title: tl || '', name: nm, phone: ph, email: em || '' });
    });
  });

  deduplicateCustomerDirectory();
  let matchedCount = 0;
  let namesSynced = 0;
  const receiptsToPersist = [];

  (state.receipts || []).forEach(r => {
    if(!r) return;
    const rawName = extractCustomerName(r);
    const title = extractCustomerTitle(r);
    const currentPhone = extractCustomerPhone(r);
    if(!r.customer || typeof r.customer !== 'object'){
      r.customer = { title: title || '', name: rawName || 'عميل', phone: currentPhone || '', email: extractCustomerEmail(r) };
    }

    let changed = false;

    // Cross reference with Customer Directory
    const matched = (typeof findCustomerInDirectory === 'function' && rawName) ? findCustomerInDirectory(rawName) : null;
    if(matched){
      const dirPhone = _getRawCustomerPhoneField(matched);
      const dirName = (_getRawCustomerNameField(matched) || '').trim();
      const dirTitle = (_getRawCustomerTitleField(matched) || '').trim();

      if(dirName && (r.CustomerName !== dirName || r.customer.name !== dirName)){
        r.CustomerName = dirName;
        r.customer.name = dirName;
        changed = true;
        namesSynced++;
      }
      if(dirTitle && (r.CustomerTitle !== dirTitle || r.customer.title !== dirTitle)){
        r.CustomerTitle = dirTitle;
        r.customer.title = dirTitle;
        changed = true;
      }
      if(dirPhone && (!r.customer.phone || !isCustomerPhoneValid(r.customer.phone))){
        r.customer.phone = dirPhone;
        r.CustomerPhone = dirPhone;
        changed = true;
        matchedCount++;
      }
    } else {
      if((!r.customer.phone || !isCustomerPhoneValid(r.customer.phone)) && isCustomerPhoneValid(currentPhone)){
        r.customer.phone = currentPhone;
        r.CustomerPhone = currentPhone;
        changed = true;
        matchedCount++;
      }
      if(isCustomerPhoneValid(r.customer.phone) && !isCustomerPhoneValid(r.CustomerPhone)){
        r.CustomerPhone = r.customer.phone;
        changed = true;
      }
      if(!r.CustomerTitle && title){
        r.CustomerTitle = title;
        changed = true;
      }
    }

    if(changed){
      receiptsToPersist.push(r);
    }
  });

  setCache('receipts', state.receipts);

  if(verbose){
    showToast(`تم ربط وتحديث جهات الاتصال (${matchedCount} رقم هاتف، ${namesSynced} اسم مصحح) بنجاح`, 'success');
    // If online and some receipts still lack phones (e.g. tracked stubs), pull full bootstrap data from cloud
    const stillMissing = (state.receipts || []).some(r => r && !isCustomerPhoneValid(_getRawCustomerPhoneField(r)));
    if(stillMissing && navigator.onLine && typeof fetchBootstrapData === 'function'){
      fetchBootstrapData(true).then(ok => {
        if(ok){
          recoverAndSyncAllCustomerPhones(false, true);
          if(typeof renderMain === 'function') renderMain();
        }
      }).catch(e => {
        console.warn('[recoverAndSyncAllCustomerPhones] Cloud bootstrap refresh failed:', e && e.message ? e.message : e);
      });
    }
  }

  if(verbose && receiptsToPersist.length > 0){
    (async () => {
      for(const rec of receiptsToPersist){
        try { await apiPost('saveReceipt', { data: receiptToRow(rec), user: (state.user ? state.user.name : 'نظام') }); } catch(e){}
      }
    })();
  }

  return { recoveredCount: matchedCount, namesSynced, totalCustomers: (state.customers || []).length };
}

/* ---------------- Receipt Date & Time Helpers ---------------- */
function formatReceiptTime(rawR){
  if(!rawR) return '';
  const rawTime = rawR.time || rawR.Time || rawR['الوقت'] || rawR['وقت الاستلام'];
  if(rawTime && typeof rawTime === 'string' && rawTime.trim()){
    return rawTime.trim();
  }
  let dateObj = null;
  const recAt = rawR.receivedAt || rawR.ReceivedAt;
  const crAt = rawR.createdAt || rawR.CreatedAt;
  const rDate = rawR.date || rawR.Date;
  const rId = rawR.id || rawR.ID || rawR['رقم الجهاز'];

  if(recAt && !isNaN(new Date(recAt).getTime())){
    dateObj = new Date(recAt);
  } else if(crAt && !isNaN(new Date(crAt).getTime())){
    dateObj = new Date(crAt);
  } else if(rDate && String(rDate).length > 10 && !isNaN(new Date(rDate).getTime())){
    dateObj = new Date(rDate);
  } else if(rId && /^r_\d{12,14}$/.test(String(rId))){
    const ts = Number(String(rId).replace('r_', ''));
    if(!isNaN(ts) && ts > 1600000000000) dateObj = new Date(ts);
  }
  if(dateObj){
    try {
      const hours = dateObj.getHours();
      const minutes = String(dateObj.getMinutes()).padStart(2, '0');
      const ampm = hours >= 12 ? 'م' : 'ص';
      const h12 = hours % 12 || 12;
      return `${h12}:${minutes} ${ampm}`;
    } catch(e){}
  }
  return '';
}

/* ---- Warranty End Date Computation Helper ---- */
function computeWarrantyEndDate(startDateStr, months = 0){
  if(!startDateStr || !months || Number(months) <= 0) return '';
  try {
    const cleanStr = String(startDateStr).slice(0, 10);
    const parts = cleanStr.split('-');
    if(parts.length !== 3) return '';
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if(isNaN(y) || isNaN(m) || isNaN(d)) return '';
    const date = new Date(y, m + Number(months), d);
    if(isNaN(date.getTime())) return '';
    const resY = date.getFullYear();
    const resM = String(date.getMonth() + 1).padStart(2, '0');
    const resD = String(date.getDate()).padStart(2, '0');
    return `${resY}-${resM}-${resD}`;
  } catch(e){
    return '';
  }
}
window.computeWarrantyEndDate = computeWarrantyEndDate;

/**
 * Formats photos for Google Sheets storage [U8].
 * Enforces a strict 40,000 character maximum limit (Google Sheets limit is 50,000 chars)
 * and maximum 6 photos per receipt. Prefers Google Drive URLs over base64 strings.
 */
function formatPhotosForSheet(photos){
  if (!Array.isArray(photos) || !photos.length) return '';
  const cappedPhotos = photos.slice(0, 6);
  const cleanList = cappedPhotos.map(p => {
    if (typeof p === 'string') {
      return p.startsWith('http') ? { url: p } : { data: p.slice(0, 4000) };
    }
    const item = {
      id: p.id || ('p_' + Date.now()),
      angle: p.angle || 'عام',
      stage: p.stage || 'intake',
      timestamp: p.timestamp || new Date().toISOString()
    };
    if (p.url && p.url.startsWith('http')) {
      item.url = p.url;
    } else if (p.url && p.url.startsWith('data:')) {
      item.thumb = p.url;
    } else if (p.thumb) {
      item.thumb = p.thumb;
    }
    return item;
  });

  let serialized = JSON.stringify(cleanList);
  if (serialized.length <= 40000) {
    return serialized;
  }

  // If base64 blobs cause length > 40,000 chars, strip inline data URLs and keep cloud URLs or offline flag
  const minimalList = cleanList.map(p => {
    if (p.url && p.url.startsWith('http')) return p;
    return {
      id: p.id,
      angle: p.angle,
      stage: p.stage,
      timestamp: p.timestamp,
      offlineStored: true
    };
  });
  let minimalSerialized = JSON.stringify(minimalList);
  return minimalSerialized.length <= 40000 ? minimalSerialized : minimalSerialized.slice(0, 40000);
}

/* ---- Mapping between internal shape and flat sheet rows ---- */
function receiptToRow(d){
  const cTitle = extractCustomerTitle(d);
  const cName = extractCustomerName(d);
  const cPhone = extractCustomerPhone(d);
  const cEmail = extractCustomerEmail(d);

  const primaryDev = (Array.isArray(d.devices) && d.devices.length > 0) ? d.devices[0] : (d.device || {});
  const devBrand = primaryDev.brand === 'أخرى' ? (primaryDev.brandOther || '') : (primaryDev.brand || '');
  const pass = primaryDev.password || (d.device && d.device.password) || d.password || '';
  const timeStr = d.time || formatReceiptTime(d) || '';
  const wMonths = Number(d.warrantyMonths != null ? d.warrantyMonths : (d.WarrantyMonths != null ? d.WarrantyMonths : 0));
  const wEnd = d.warrantyEnd || (wMonths > 0 && (d.deliveryDate || d.date) ? computeWarrantyEndDate(d.deliveryDate || d.date, wMonths) : '');
  const approvalJSON = d.customerApproval ? (typeof d.customerApproval === 'string' ? d.customerApproval : JSON.stringify(d.customerApproval)) : '';

  const rawRev = d._Rev != null ? d._Rev : d._rev;
  const revVal = (rawRev != null && rawRev !== '' && Number.isFinite(Number(rawRev))) ? Number(rawRev) : '';

  return {
    ID: d.id, ReceiptNumber: d.receiptNumber, TrackToken: d.trackToken || d.TrackToken || '', Date: d.date, Time: timeStr,
    ReceivedAt: d.receivedAt || d.createdAt || '',
    CustomerTitle: cTitle, CustomerName: cName, CustomerPhone: cPhone, CustomerEmail: cEmail,
    Category: primaryDev.category || 'لابتوب', Brand: devBrand,
    Model: primaryDev.model || '', Accessories: primaryDev.accessories || '', Password: pass,
    Faults: (d.faults||[]).join('، '), FaultNotes: d.faultNotes || primaryDev.faultNotes || '',
    Technician: d.technician || primaryDev.technician || '', Cost: d.cost, Deposit: d.deposit, Refunded: d.refunded || 0,
    RefundMethod: d.refundMethod != null ? d.refundMethod : (d.RefundMethod || ''),
    RefundReason: d.refundReason != null ? d.refundReason : (d.RefundReason || ''),
    PartsCost: d.partsCost || 0, PartsUsed: d.partsUsed || '',
    PartsJSON: (Array.isArray(d.partsList) && d.partsList.length) ? JSON.stringify(d.partsList) : (typeof d.partsJSON === 'string' ? d.partsJSON : ''),
    InspectionFee: d.inspectionFee != null ? d.inspectionFee : '',
    EstimateTime: d.estimateTime || '',
    Warranty: d.warranty || (wMonths > 0 ? `${wMonths} شهور ضد عيوب الصناعة` : 'بدون ضمان'),
    WarrantyMonths: wMonths,
    WarrantyEnd: wEnd,
    CustomerApprovalJSON: approvalJSON,
    ServiceItems: (Array.isArray(d.serviceItems) && d.serviceItems.length) ? JSON.stringify(d.serviceItems) : '',
    Devices: (Array.isArray(d.devices) && d.devices.length) ? JSON.stringify(d.devices) : '',
    Photos: formatPhotosForSheet(d.photos),
    OtherAccountDesc: d.otherAccountDesc || '',
    OtherAccountAmount: Number(d.otherAccountAmount || 0),
    DeliveryDate: d.deliveryDate, Status: d.status, Paid: d.paid ? 'TRUE' : 'FALSE',
    Bonus: d.bonus || '', CreatedBy: d.createdBy, UpdatedBy: d.updatedBy, UpdatedAt: d.updatedAt,
    PreviousReceiptID: d.previousReceiptId || '', PreviousReceiptNumber: d.previousReceiptNumber || '',
    RootReceiptID: d.rootReceiptId || '', ReIntakeReason: d.reIntakeReason || '', ServiceCycle: d.serviceCycle || 1,
    NextReceiptID: d.nextReceiptId || '', NextReceiptNumber: d.nextReceiptNumber || '',
    OdooExtJSON: (typeof packReceiptExtJson === 'function') ? packReceiptExtJson(d) : '',
    _Rev: revVal,
    _UpdatedAt: d._UpdatedAt || d._updatedAt || d.updatedAt || d.UpdatedAt || '',
    _DeletedAt: d._DeletedAt || d._deletedAt || '',
    _DeviceId: d._DeviceId || d._deviceId || ''
  };
}

function rowToReceipt(row){
  const cTitle = extractCustomerTitle(row);
  const cName = extractCustomerName(row);
  const cPhone = extractCustomerPhone(row);
  const cEmail = extractCustomerEmail(row);

  let sItems = [];
  if(Array.isArray(row.serviceItems)) sItems = row.serviceItems;
  else if(Array.isArray(row.ServiceItems)) sItems = row.ServiceItems;
  else {
    const rawS = row.ServiceItems || row.serviceItems;
    if(typeof rawS === 'string' && rawS.trim()){
      try { const p = JSON.parse(rawS); if(Array.isArray(p)) sItems = p; } catch(e){}
    }
  }

  const pass = row.Password || row.password || (row.device && row.device.password) || '';
  const timeStr = row.Time || row.time || row['الوقت'] || row['وقت الاستلام'] || '';
  const recAt = row.ReceivedAt || row.receivedAt || row.CreatedAt || row.createdAt || '';

  const refundMethod = row.RefundMethod != null ? String(row.RefundMethod) : (row.refundMethod != null ? String(row.refundMethod) : '');
  const refundReason = row.RefundReason != null ? String(row.RefundReason) : (row.refundReason != null ? String(row.refundReason) : '');
  const rawRev = row._Rev != null ? row._Rev : row._rev;
  const parsedRev = (rawRev != null && rawRev !== '' && Number.isFinite(Number(rawRev))) ? Number(rawRev) : 0;

  return {
    id: row.ID || row.id || row['رقم الجهاز'] || ('rec_' + Date.now() + '_' + Math.floor(Math.random()*1000)),
    receiptNumber: row.ReceiptNumber || row.receiptNumber || row['رقم الإيصال'] || row['رقم الايصال'] || '',
    date: row.Date || row.date || row['التاريخ'] || '',
    time: timeStr,
    receivedAt: recAt,
    createdAt: row.CreatedAt || row.createdAt || recAt,
    customer: {
      title: cTitle,
      name: cName || 'عميل',
      phone: cPhone,
      email: cEmail
    },
    device: {
      category: row.Category || row.category || (row.device && row.device.category) || 'لابتوب',
      brand: row.Brand || row.brand || (row.device && row.device.brand) || '',
      brandOther: (row.device && row.device.brandOther) || '',
      model: row.Model || row.model || (row.device && row.device.model) || '',
      accessories: row.Accessories || row.accessories || (row.device && row.device.accessories) || '',
      password: pass
    },
    password: pass,
    faults: row.Faults ? (Array.isArray(row.Faults) ? row.Faults : String(row.Faults).split('، ').filter(Boolean)) : (row.faults || []),
    faultNotes: row.FaultNotes || row.faultNotes || '',
    technician: row.Technician || row.technician || '',
    cost: row.Cost != null ? row.Cost : row.cost,
    deposit: row.Deposit != null ? row.Deposit : row.deposit,
    refunded: Number(row.Refunded || row.refunded || 0),
    refundMethod,
    RefundMethod: refundMethod,
    refundReason,
    RefundReason: refundReason,
    partsCost: Number(row.PartsCost || row.partsCost || 0),
    partsUsed: row.PartsUsed || row.partsUsed || '',
    partsList: (()=>{
      const pRaw = row.PartsJSON || row.partsJSON || row.partsList;
      if(Array.isArray(pRaw)) return pRaw;
      if(typeof pRaw === 'string' && pRaw.trim()){
        try { const parsed = JSON.parse(pRaw); if(Array.isArray(parsed)) return parsed; } catch(e){}
      }
      return [];
    })(),
    inspectionFee: (row.InspectionFee != null && row.InspectionFee !== '') ? Number(row.InspectionFee) : ((row.inspectionFee != null && row.inspectionFee !== '') ? Number(row.inspectionFee) : null),
    estimateTime: row.EstimateTime || row.estimateTime || '',
    warranty: row.Warranty || row.warranty || (Number(row.WarrantyMonths != null ? row.WarrantyMonths : (row.warrantyMonths != null ? row.warrantyMonths : 0)) > 0 ? `${Number(row.WarrantyMonths != null ? row.WarrantyMonths : row.warrantyMonths)} شهور ضد عيوب الصناعة` : 'بدون ضمان'),
    warrantyMonths: Number(row.WarrantyMonths != null ? row.WarrantyMonths : (row.warrantyMonths != null ? row.warrantyMonths : 0)),
    warrantyEnd: row.WarrantyEnd || row.warrantyEnd || ((Number(row.WarrantyMonths != null ? row.WarrantyMonths : (row.warrantyMonths != null ? row.warrantyMonths : 0)) > 0 && (row.DeliveryDate || row.Date || row.date)) ? computeWarrantyEndDate(row.DeliveryDate || row.Date || row.date, Number(row.WarrantyMonths != null ? row.WarrantyMonths : row.warrantyMonths)) : ''),
    customerApproval: (()=>{
      const rawA = row.CustomerApprovalJSON || row.customerApprovalJSON || row.CustomerApproval || row.customerApproval;
      if(rawA && typeof rawA === 'object') return rawA;
      if(typeof rawA === 'string' && rawA.trim()){
        try { const p = JSON.parse(rawA); if(p && typeof p === 'object') return p; }catch(e){}
      }
      return null;
    })(),
    serviceItems: sItems,
    otherAccountDesc: row.OtherAccountDesc || row.otherAccountDesc || '',
    otherAccountAmount: Number(row.OtherAccountAmount != null ? row.OtherAccountAmount : (row.otherAccountAmount || 0)),
    deliveryDate: row.DeliveryDate || row.deliveryDate || '',
    trackToken: row.TrackToken || row.trackToken || '',
    status: row.Status || row.status || 'قيد الفحص',
    paid: String(row.Paid).toUpperCase() === 'TRUE' || row.paid === true,
    bonus: row.Bonus || row.bonus || '',
    createdBy: row.CreatedBy || row.createdBy || '',
    updatedBy: row.UpdatedBy || row.updatedBy || '',
    updatedAt: row.UpdatedAt || row.updatedAt || '',
    _Rev: parsedRev,
    _UpdatedAt: row._UpdatedAt || row._updatedAt || row.UpdatedAt || row.updatedAt || '',
    _DeletedAt: row._DeletedAt || row._deletedAt || '',
    _DeviceId: row._DeviceId || row._deviceId || '',
    previousReceiptId: row.PreviousReceiptID || row.previousReceiptId || '',
    previousReceiptNumber: row.PreviousReceiptNumber || row.previousReceiptNumber || '',
    rootReceiptId: row.RootReceiptID || row.rootReceiptId || '',
    reIntakeReason: row.ReIntakeReason || row.reIntakeReason || '',
    serviceCycle: Number(row.ServiceCycle || row.serviceCycle || 1),
    nextReceiptId: row.NextReceiptID || row.nextReceiptId || '',
    nextReceiptNumber: row.NextReceiptNumber || row.nextReceiptNumber || '',
    maintenanceHistory: row.maintenanceHistory || [],
    devices: (()=>{
      const rawD = row.Devices || row.devices;
      if(Array.isArray(rawD) && rawD.length) return rawD;
      if(typeof rawD === 'string' && rawD.trim()){
        try{ const p = JSON.parse(rawD); if(Array.isArray(p) && p.length) return p; }catch(e){}
      }
      return null;
    })(),
    photos: (()=>{
      const rawP = row.Photos || row.photos;
      if(Array.isArray(rawP)) return rawP;
      if(typeof rawP === 'string' && rawP.trim()){
        try { const p = JSON.parse(rawP); if(Array.isArray(p)) return p; } catch(e){}
      }
      return [];
    })(),
    OdooExtJSON: row.OdooExtJSON || row.odooExtJSON || ''
  };
}

/* Master Normalizer for Maintenance Receipts to guarantee fault-tolerant operations */
function normalizeReceipt(r){
  if(!r || typeof r !== 'object') return null;
  if(r._isNormalized) return r;

  // Guarantee ID is ALWAYS present and string
  if(!r.id){
    r.id = r.ID || r['رقم الجهاز'] || r['كود'] || ('rec_' + Date.now() + '_' + Math.floor(Math.random()*100000));
  }
  r.id = String(r.id);

  // Guarantee Receipt Number is ALWAYS present and string
  if(!r.receiptNumber){
    r.receiptNumber = r.ReceiptNumber || r['رقم الإيصال'] || r['رقم الايصال'] || ('MT-' + (r.id || Date.now()));
  }
  r.receiptNumber = String(r.receiptNumber);

  // Normalize TrackToken
  r.trackToken = String(r.trackToken || r.TrackToken || '');
  r.TrackToken = r.trackToken;

  // Normalize Date & Time
  r.date = r.date || r.Date || '';
  r.time = r.time || r.Time || (typeof formatReceiptTime === 'function' ? formatReceiptTime(r) : '');
  r.receivedAt = r.receivedAt || r.ReceivedAt || r.createdAt || r.CreatedAt || '';
  r.createdAt = r.createdAt || r.CreatedAt || r.receivedAt || '';

  // Normalize Status
  r.status = String(r.status || r.Status || 'قيد الفحص');
  r.Status = r.status;

  // Normalize Customer
  const cTitle = extractCustomerTitle(r);
  const cName = extractCustomerName(r) || 'عميل';
  const cPhone = extractCustomerPhone(r);
  const cEmail = extractCustomerEmail(r);

  if(!r.customer || typeof r.customer !== 'object'){
    r.customer = {
      title: cTitle || '',
      name: cName,
      phone: cPhone || '',
      email: cEmail || ''
    };
  }
  if(!r.customer.title || !CUSTOMER_TITLES.includes(r.customer.title)) {
    r.customer.title = cTitle || r.customer.title || '';
  }
  r.customer.title = String(r.customer.title || '');
  r.CustomerTitle = r.customer.title;

  if(!r.customer.name || r.customer.name === 'عميل' || parseCustomerTitleAndName(r.customer.name).title){
    r.customer.name = cName;
  }
  r.customer.name = String(r.customer.name || 'عميل');
  r.CustomerName = r.customer.name;

  if(!r.customer.phone || r.customer.phone === '0000000000'){
    r.customer.phone = cPhone || '';
  }
  r.customer.phone = String(r.customer.phone || '');
  r.CustomerPhone = r.customer.phone;

  if(r.customer.email == null) r.customer.email = cEmail || '';
  r.customer.email = String(r.customer.email || '');
  r.CustomerEmail = r.customer.email;

  // Normalize Device
  const pass = String((r.device && r.device.password) || r.password || r.Password || '');
  if(!r.device || typeof r.device !== 'object'){
    r.device = {
      category: r.category || r.Category || 'لابتوب',
      brand: r.brand || r.Brand || '',
      brandOther: r.brandOther || '',
      model: r.model || r.Model || '',
      accessories: r.accessories || r.Accessories || '',
      password: pass
    };
  }
  r.device.category = String(r.device.category || 'أخرى');
  r.device.brand = String(r.device.brand != null ? r.device.brand : '');
  r.device.brandOther = String(r.device.brandOther != null ? r.device.brandOther : '');
  r.device.model = String(r.device.model != null ? r.device.model : '');
  r.device.accessories = String(r.device.accessories != null ? r.device.accessories : '');
  r.device.password = pass;
  r.password = pass;

  // Normalize Faults strictly as an Array of strings
  if(!Array.isArray(r.faults)){
    if(typeof r.faults === 'string' && r.faults.trim()){
      r.faults = r.faults.replace(/،/g, ',').split(',').map(s=>s.trim()).filter(Boolean);
    } else if(r.Faults){
      if(Array.isArray(r.Faults)){
        r.faults = r.Faults.slice();
      } else {
        r.faults = String(r.Faults).replace(/،/g, ',').split(',').map(s=>s.trim()).filter(Boolean);
      }
    } else {
      r.faults = [];
    }
  }

  // Normalize Service Items (بنود الصيانة المستحقة)
  if(!Array.isArray(r.serviceItems)){
    if(typeof r.serviceItems === 'string' && r.serviceItems.trim()){
      try { const p = JSON.parse(r.serviceItems); if(Array.isArray(p)) r.serviceItems = p; else r.serviceItems = []; } catch(e){ r.serviceItems = []; }
    } else if(r.ServiceItems){
      if(Array.isArray(r.ServiceItems)) r.serviceItems = r.ServiceItems;
      else if(typeof r.ServiceItems === 'string' && r.ServiceItems.trim()){
        try { const p = JSON.parse(r.ServiceItems); if(Array.isArray(p)) r.serviceItems = p; else r.serviceItems = []; } catch(e){ r.serviceItems = []; }
      } else { r.serviceItems = []; }
    } else {
      r.serviceItems = [];
    }
  }
  r.serviceItems = r.serviceItems.map(it => ({
    desc: String(it && it.desc != null ? it.desc : ''),
    price: Number(it && it.price != null ? it.price : 0)
  }));

  // Normalize Other Customer Account (حساب إضافي / سابق على العميل)
  r.otherAccountDesc = String(r.otherAccountDesc != null ? r.otherAccountDesc : (r.OtherAccountDesc || ''));
  r.otherAccountAmount = Number(r.otherAccountAmount != null ? r.otherAccountAmount : (r.OtherAccountAmount || 0));

  // Financial fields normalization (safe finite numbers; never propagate NaN)
  const _safeNum = (v) => {
    const n = (typeof parseMoney === 'function') ? parseMoney(v) : Number(v || 0);
    return Number.isFinite(n) ? n : 0;
  };
  r.cost = _safeNum(r.cost != null ? r.cost : r.Cost);
  r.partsCost = _safeNum(r.partsCost != null ? r.partsCost : r.PartsCost);
  r.deposit = _safeNum(r.deposit != null ? r.deposit : r.Deposit);
  r.refunded = _safeNum(r.refunded != null ? r.refunded : r.Refunded);
  r.refundMethod = String(r.refundMethod != null ? r.refundMethod : (r.RefundMethod || ''));
  r.RefundMethod = r.refundMethod;
  r.refundReason = String(r.refundReason != null ? r.refundReason : (r.RefundReason || ''));
  r.RefundReason = r.refundReason;
  if (r._Rev == null && r._rev != null) r._Rev = Number(r._rev) || 0;
  if (r._UpdatedAt == null && r._updatedAt != null) r._UpdatedAt = String(r._updatedAt);
  if (r._DeletedAt == null && r._deletedAt != null) r._DeletedAt = String(r._deletedAt);
  if (r._DeviceId == null && r._deviceId != null) r._DeviceId = String(r._deviceId);

  // Normalize Photos (توثيق صور وفيديوهات حالة الجهاز عند الاستلام والتسليم)
  let rawPhotos = r.photos || r.Photos;
  if(typeof rawPhotos === 'string' && rawPhotos.trim()){
    try {
      const p = JSON.parse(rawPhotos);
      if(Array.isArray(p)) rawPhotos = p;
    } catch(e){}
  }
  if(!Array.isArray(rawPhotos)) rawPhotos = [];
  r.photos = rawPhotos.map((p, pIdx) => ({
    id: String(p.id || ('photo_' + Date.now() + '_' + pIdx)),
    url: String(p.url || p.thumb || ''),
    thumb: String(p.thumb || p.url || ''),
    angle: String(p.angle || 'عام'),
    stage: String(p.stage || 'intake'),
    timestamp: String(p.timestamp || new Date().toISOString()),
    note: String(p.note || '')
  }));

  // Normalize Devices (دعم استلام أكثر من جهاز في الإيصال الواحد)
  let rawDevs = r.devices || r.Devices;
  if(typeof rawDevs === 'string' && rawDevs.trim()){
    try {
      const p = JSON.parse(rawDevs);
      if(Array.isArray(p)) rawDevs = p;
    } catch(e){}
  }
  if(!Array.isArray(rawDevs) || rawDevs.length === 0){
    rawDevs = [
      {
        id: 'dev_1',
        category: String(r.device.category || 'لابتوب'),
        brand: String(r.device.brand || ''),
        brandOther: String(r.device.brandOther || ''),
        model: String(r.device.model || ''),
        accessories: String(r.device.accessories || ''),
        password: String(pass || ''),
        faults: Array.isArray(r.faults) ? [...r.faults] : [],
        faultNotes: String(r.faultNotes || ''),
        technician: String(r.technician || ''),
        status: String(r.status || 'قيد الفحص'),
        deliveredAt: String(r.deliveryDate || ''),
        deliveredBy: '',
        deliveryNotes: '',
        photos: r.photos || []
      }
    ];
  } else {
    rawDevs = rawDevs.map((d, idx) => ({
      id: String(d.id || ('dev_' + (idx + 1))),
      category: String(d.category || (idx === 0 && r.device ? r.device.category : '') || 'لابتوب'),
      brand: String(d.brand != null && d.brand !== '' ? d.brand : (idx === 0 && r.device ? (r.device.brand || '') : '')),
      brandOther: String(d.brandOther != null ? d.brandOther : ''),
      model: String(d.model != null ? d.model : ''),
      imei: String(d.imei != null ? d.imei : ''),
      lockType: String(d.lockType || 'بدون'),
      lockPattern: String(d.lockPattern || ''),
      specs: (d.specs && typeof d.specs === 'object') ? d.specs : { ram: '', storage: '', gpuCpu: '', charger: '' },
      qaChecklist: (d.qaChecklist && typeof d.qaChecklist === 'object') ? d.qaChecklist : {},
      benchLog: (d.benchLog && typeof d.benchLog === 'object') ? d.benchLog : {},
      accessories: String(d.accessories != null ? d.accessories : ''),
      password: String(d.password != null ? d.password : (idx === 0 ? pass : '')),
      faults: Array.isArray(d.faults) ? d.faults.map(String) : (typeof d.faults === 'string' ? d.faults.split('، ').filter(Boolean) : []),
      faultNotes: String(d.faultNotes != null ? d.faultNotes : ''),
      technician: String(d.technician != null ? d.technician : (r.technician || '')),
      status: String(d.status || r.status || 'قيد الفحص'),
      deliveredAt: String(d.deliveredAt || (d.status === 'تم التسليم' && r.deliveryDate ? r.deliveryDate : '')),
      deliveredBy: String(d.deliveredBy || ''),
      deliveryNotes: String(d.deliveryNotes || ''),
      photos: Array.isArray(d.photos) ? d.photos : []
    }));
  }
  r.devices = rawDevs;

  // Unify Device Model: r.devices is the single source of truth
  if(r.activeDeviceIndex == null || r.activeDeviceIndex < 0 || r.activeDeviceIndex >= r.devices.length){
    r.activeDeviceIndex = 0;
  }
  try {
    Object.defineProperty(r, 'device', {
      configurable: true,
      enumerable: true,
      get() {
        if(!this.devices || !this.devices.length) return {};
        const idx = (this.activeDeviceIndex != null && this.activeDeviceIndex >= 0 && this.activeDeviceIndex < this.devices.length) ? this.activeDeviceIndex : 0;
        return this.devices[idx] || this.devices[0] || {};
      },
      set(val) {
        if(!this.devices) this.devices = [];
        const idx = (this.activeDeviceIndex != null && this.activeDeviceIndex >= 0) ? this.activeDeviceIndex : 0;
        if(val && typeof val === 'object'){
          this.devices[idx] = Object.assign({}, this.devices[idx] || {}, val);
        } else {
          this.devices[idx] = val;
        }
      }
    });
  } catch(e){}

  if(r.devices.length === 1){
    const d0 = r.devices[0];
    if(Array.isArray(d0.faults) && d0.faults.length && (!r.faults || !r.faults.length)){
      r.faults = [...d0.faults];
    }
    if(d0.faultNotes && !r.faultNotes) r.faultNotes = d0.faultNotes;
    if(d0.photos && d0.photos.length && (!r.photos || !r.photos.length)){
      r.photos = d0.photos;
    } else if(r.photos && r.photos.length && (!d0.photos || !d0.photos.length)){
      d0.photos = r.photos;
    }
  }

  // Normalize Warranty
  r.warrantyMonths = Number(r.warrantyMonths != null ? r.warrantyMonths : (r.WarrantyMonths != null ? r.WarrantyMonths : 0));
  if(isNaN(r.warrantyMonths) || r.warrantyMonths < 0) r.warrantyMonths = 0;
  r.WarrantyMonths = r.warrantyMonths;

  if(r.warrantyMonths > 0){
    r.warranty = r.warranty || r.Warranty || `${r.warrantyMonths} شهور ضد عيوب الصناعة`;
    r.warrantyEnd = r.warrantyEnd || r.WarrantyEnd || computeWarrantyEndDate(r.deliveryDate || r.date, r.warrantyMonths);
  } else {
    r.warranty = r.warranty || r.Warranty || 'بدون ضمان';
    r.warrantyEnd = '';
  }
  r.WarrantyEnd = r.warrantyEnd;
  r.Warranty = r.warranty;

  // Normalize Customer Approval
  if(!r.customerApproval){
    const rawA = r.CustomerApprovalJSON || r.customerApprovalJSON || r.CustomerApproval;
    if(rawA && typeof rawA === 'object'){
      r.customerApproval = rawA;
    } else if(typeof rawA === 'string' && rawA.trim()){
      try { const p = JSON.parse(rawA); if(p && typeof p === 'object') r.customerApproval = p; } catch(e){}
    }
  }
  if(r.customerApproval && typeof r.customerApproval === 'object'){
    r.customerApproval.approved = r.customerApproval.approved !== false;
    r.customerApproval.approverName = String(r.customerApproval.approverName || (r.customer && r.customer.name) || '');
    r.customerApproval.channel = String(r.customerApproval.channel || 'هاتف');
    r.customerApproval.approvedCost = Number(r.customerApproval.approvedCost != null ? r.customerApproval.approvedCost : (r.cost || 0));
    r.customerApproval.approvedAt = String(r.customerApproval.approvedAt || r.updatedAt || r.date || '');
    r.customerApproval.recordedBy = String(r.customerApproval.recordedBy || (state.user && state.user.name) || 'نظام');
    r.customerApproval.notes = String(r.customerApproval.notes || '');
  }

  // Unpack Odoo 20 & Maintenance Pro extended fields (backward compatible)
  if(typeof unpackReceiptExtJson === 'function'){
    unpackReceiptExtJson(r.OdooExtJSON || r.odooExtJSON || null, r);
  }

  r._isNormalized = true;
  return r;
}

/**
 * Computes the unified total cost/due for a maintenance receipt.
 * Formula: Cost + PartsCost + OtherAccountAmount (0 for customer when Under Warranty)
 * @param {object} rawR - Receipt object
 * @returns {number} Total due in EGP
 */
function getReceiptTotalDue(rawR){
  if(!rawR) return 0;
  if(rawR.isUnderWarranty) return 0;
  const cost = Number(rawR.cost != null ? rawR.cost : (rawR.Cost || 0));
  const partsCost = Number(rawR.partsCost != null ? rawR.partsCost : (rawR.PartsCost || 0));
  const otherAccountAmount = Number(rawR.otherAccountAmount != null ? rawR.otherAccountAmount : (rawR.OtherAccountAmount || 0));
  const sum = cost + partsCost + otherAccountAmount;
  return (typeof round2 === 'function') ? round2(sum) : (Math.round(sum * 100) / 100);
}

/**
 * Computes the unified remaining balance for a maintenance receipt.
 * Formula: Math.max(0, TotalDue - (Deposit - Refunded))
 * @param {object} rawR - Receipt object
 * @returns {number} Remaining balance in EGP
 */
function getReceiptRemaining(rawR){
  if(!rawR) return 0;
  const totalDue = getReceiptTotalDue(rawR);
  const deposit = Number(rawR.deposit != null ? rawR.deposit : (rawR.Deposit || 0));
  const refunded = Number(rawR.refunded != null ? rawR.refunded : (rawR.Refunded || 0));
  const effectivePaid = Math.max(0, deposit - refunded);
  const rem = totalDue - effectivePaid;
  const rounded = (typeof round2 === 'function') ? round2(rem) : (Math.round(rem * 100) / 100);
  return Math.max(0, rounded);
}

window.getReceiptTotalDue = getReceiptTotalDue;
window.getReceiptRemaining = getReceiptRemaining;

/**
 * Calculates the overall status of a receipt based on its devices.
 * If all devices are delivered -> 'تم التسليم'
 * If some are delivered and some are not -> 'تسليم جزئي'
 * Otherwise preserves active status.
 * @param {object} r - Receipt object
 * @returns {string} Overall receipt status
 */
function computeReceiptOverallStatus(r){
  if(!r) return 'قيد الفحص';
  const devs = Array.isArray(r.devices) && r.devices.length ? r.devices : null;
  if(!devs || devs.length === 1){
    return (devs && devs[0] && devs[0].status) || r.status || 'قيد الفحص';
  }
  const deliveredCount = devs.filter(d => d.status === 'تم التسليم').length;
  if(deliveredCount === devs.length){
    return 'تم التسليم';
  }
  if(deliveredCount > 0){
    return 'تسليم جزئي';
  }
  if(r.status === 'تم التسليم' || r.status === 'تسليم جزئي'){
    const anyDone = devs.some(d => d.status === 'مكتمل');
    return anyDone ? 'مكتمل' : 'قيد الفحص';
  }
  return r.status || 'قيد الفحص';
}
window.computeReceiptOverallStatus = computeReceiptOverallStatus;

/* Safe universal receipt finder by String ID or Receipt Number */
function findReceiptByIdOrNum(queryId, queryNum){
  if(queryId == null && queryNum == null) return null;
  const qId = queryId != null ? String(queryId).trim().toLowerCase() : '';
  const qNum = queryNum != null ? String(queryNum).trim().toLowerCase() : '';
  if(!qId && !qNum) return null;

  const list = state.receipts || [];

  // Phase 1: STRICT ID match first! (unique record ID)
  if(qId){
    const matchById = list.find(x => {
      if(!x) return false;
      const xId = String(x.id != null ? x.id : (x.ID != null ? x.ID : (x['رقم الجهاز'] || ''))).trim().toLowerCase();
      return xId === qId;
    });
    if(matchById) return normalizeReceipt(matchById);
  }

  // Phase 2: If queryId didn't match any record's xId, check if queryId is a receiptNumber
  if(qId && (!qNum || qId === qNum)){
    const matchByNumAsId = list.find(x => {
      if(!x) return false;
      const xNum = String(x.receiptNumber != null ? x.receiptNumber : (x.ReceiptNumber != null ? x.ReceiptNumber : (x['رقم الإيصال'] || (x['رقم الايصال'] || '')))).trim().toLowerCase();
      return xNum === qId;
    });
    if(matchByNumAsId) return normalizeReceipt(matchByNumAsId);
  }

  // Phase 3: Fallback to queryNum only if queryId did not match any record
  if(qNum){
    const matchByNum = list.find(x => {
      if(!x) return false;
      const xNum = String(x.receiptNumber != null ? x.receiptNumber : (x.ReceiptNumber != null ? x.ReceiptNumber : (x['رقم الإيصال'] || (x['رقم الايصال'] || '')))).trim().toLowerCase();
      const xId = String(x.id != null ? x.id : (x.ID != null ? x.ID : (x['رقم الجهاز'] || ''))).trim().toLowerCase();
      return xNum === qNum || xId === qNum;
    });
    if(matchByNum) return normalizeReceipt(matchByNum);
  }

  return null;
}

/* ---------------- Optimistic Status & Conflict Protection Engine ---------------- */
const _optimisticReceiptLocks = new Map(); // key -> { status, timestamp }

function markReceiptOptimisticallyUpdated(key, status){
  if(!key) return;
  const k = String(key).trim().toLowerCase();
  _optimisticReceiptLocks.set(k, { status, timestamp: Date.now() });
}

function getOptimisticReceiptStatus(key){
  if(!key) return null;
  const k = String(key).trim().toLowerCase();
  const entry = _optimisticReceiptLocks.get(k);
  if(!entry) return null;
  if(Date.now() - entry.timestamp > 180000){ // 3 min expiry window
    _optimisticReceiptLocks.delete(k);
    return null;
  }
  return entry.status;
}

function _isSetLike(val){
  return !!val && typeof val === 'object' &&
    (val instanceof Set || Object.prototype.toString.call(val) === '[object Set]' ||
      (typeof val.has === 'function' && typeof val.forEach === 'function' && typeof val.get !== 'function'));
}

function _isMapLike(val){
  return !!val && typeof val === 'object' &&
    (val instanceof Map || Object.prototype.toString.call(val) === '[object Map]' ||
      (typeof val.get === 'function' && typeof val.has === 'function' && typeof val.forEach === 'function'));
}

function _normalizeTombstoneKey(rawKey){
  if(rawKey == null) return '';
  let k = String(rawKey).trim().toLowerCase();
  if(!k) return '';
  if(k.startsWith('receipts::')) k = k.slice('receipts::'.length);
  return k;
}

function _collectReceiptTombstones(tombstonesOrOpts, syncQueue, cloudReceipts, localReceipts){
  const tombstoneKeys = new Set();
  const addKey = (val) => {
    const k = _normalizeTombstoneKey(val);
    if(k) tombstoneKeys.add(k);
  };
  const ingestCollection = (src) => {
    if(!src) return;
    if(_isSetLike(src)){
      src.forEach(v => {
        if(v && typeof v === 'object'){
          addKey(v.entityId || v.id || v.ID || v.receiptNumber || v.ReceiptNumber);
        } else {
          addKey(v);
        }
      });
    } else if(_isMapLike(src)){
      src.forEach((val, key) => {
        addKey(key);
        if(val && typeof val === 'object'){
          addKey(val.entityId || val.id || val.ID || val.receiptNumber || val.ReceiptNumber);
        }
      });
    } else if(Array.isArray(src)){
      src.forEach(item => {
        if(typeof item === 'string' || typeof item === 'number'){
          addKey(item);
        } else if(item && typeof item === 'object' && !item.action){
          addKey(item.entityId || item.id || item.ID || item.receiptNumber || item.ReceiptNumber || item._pk);
        }
      });
    } else if(typeof src === 'object'){
      Object.keys(src).forEach(k => {
        if(src[k]) addKey(k);
      });
    }
  };

  if(_isSetLike(tombstonesOrOpts) || _isMapLike(tombstonesOrOpts)){
    ingestCollection(tombstonesOrOpts);
  } else if(Array.isArray(tombstonesOrOpts)){
    ingestCollection(tombstonesOrOpts);
  } else if(tombstonesOrOpts && typeof tombstonesOrOpts === 'object'){
    ingestCollection(tombstonesOrOpts.tombstones);
  }

  // Record tombstones from any cloud or local record carrying _DeletedAt
  const scanDeleted = (list) => {
    if(!Array.isArray(list)) return;
    list.forEach(r => {
      if(!r || typeof r !== 'object') return;
      const delAt = r._DeletedAt || r._deletedAt || r.deletedAt || '';
      if(delAt && String(delAt).trim()){
        addKey(r.id != null ? r.id : r.ID);
        addKey(r.receiptNumber != null ? r.receiptNumber : r.ReceiptNumber);
      }
    });
  };
  scanDeleted(cloudReceipts);
  scanDeleted(localReceipts);

  // Also honor pending offline deleteReceipt ops in syncQueue
  (syncQueue || []).forEach(qItem => {
    if(!qItem || qItem.action !== 'deleteReceipt') return;
    const d = qItem.data && (qItem.data.data || qItem.data);
    if(!d) return;
    addKey(d.id != null ? d.id : d.ID);
    addKey(d.receiptNumber != null ? d.receiptNumber : d.ReceiptNumber);
  });

  return tombstoneKeys;
}

function _isReceiptTombstoned(r, tombstoneKeys){
  if(!r || typeof r !== 'object') return true;
  const delAt = r._DeletedAt || r._deletedAt || r.deletedAt || '';
  if(delAt && String(delAt).trim()) return true;
  const k1 = _normalizeTombstoneKey(r.id != null ? r.id : r.ID);
  const k2 = _normalizeTombstoneKey(r.receiptNumber != null ? r.receiptNumber : r.ReceiptNumber);
  return (k1 && tombstoneKeys.has(k1)) || (k2 && tombstoneKeys.has(k2));
}

function mergeCloudReceiptsWithLocal(cloudReceipts, localReceipts, tombstonesOrOpts){
  const isOptsObj = tombstonesOrOpts && typeof tombstonesOrOpts === 'object' &&
    !_isSetLike(tombstonesOrOpts) && !_isMapLike(tombstonesOrOpts) && !Array.isArray(tombstonesOrOpts);
  const isLegacyQueueArg = Array.isArray(tombstonesOrOpts) && tombstonesOrOpts.some(x => x && typeof x === 'object' && typeof x.action === 'string');

  const syncQueue = isLegacyQueueArg
    ? tombstonesOrOpts
    : (isOptsObj && Array.isArray(tombstonesOrOpts.syncQueue))
      ? tombstonesOrOpts.syncQueue
      : ((typeof getSyncQueue === 'function') ? getSyncQueue() : []);

  const pendingIds = new Set();
  if(isOptsObj && tombstonesOrOpts.pendingIds){
    const rawPending = tombstonesOrOpts.pendingIds;
    if(_isSetLike(rawPending) || Array.isArray(rawPending)){
      rawPending.forEach(p => {
        const k = _normalizeTombstoneKey(p);
        if(k) pendingIds.add(k);
      });
    }
  }

  const tombstoneKeys = _collectReceiptTombstones(tombstonesOrOpts, syncQueue, cloudReceipts, localReceipts);

  if(!Array.isArray(cloudReceipts)){
    return Array.isArray(localReceipts) ? localReceipts.filter(r => !_isReceiptTombstoned(r, tombstoneKeys)) : [];
  }
  if(!Array.isArray(localReceipts) || localReceipts.length === 0){
    return cloudReceipts.filter(r => !_isReceiptTombstoned(r, tombstoneKeys));
  }

  const localMap = new Map();
  localReceipts.forEach(r => {
    if(!r || _isReceiptTombstoned(r, tombstoneKeys)) return;
    const k1 = r.id != null ? String(r.id).trim().toLowerCase() : '';
    const k2 = r.receiptNumber != null ? String(r.receiptNumber).trim().toLowerCase() : '';
    if(k1) localMap.set(k1, r);
    if(k2) localMap.set(k2, r);
  });

  let queueEnriched = false;

  const merged = [];
  cloudReceipts.forEach(cloudR => {
    if(!cloudR) return;
    if(_isReceiptTombstoned(cloudR, tombstoneKeys)) return;

    const k1 = cloudR.id != null ? String(cloudR.id).trim().toLowerCase() : '';
    const k2 = cloudR.receiptNumber != null ? String(cloudR.receiptNumber).trim().toLowerCase() : '';
    const localR = (k1 && localMap.get(k1)) || (k2 && localMap.get(k2));

    if(!localR){
      merged.push(cloudR);
      return;
    }

    const cloudPhone = _getRawCustomerPhoneField(cloudR);
    const localPhone = _getRawCustomerPhoneField(localR);
    const bestPhone = cloudPhone || localPhone || '';
    const cloudTitle = _getRawCustomerTitleField(cloudR);
    const localTitle = _getRawCustomerTitleField(localR);
    const bestTitle = localTitle || cloudTitle || '';
    const cloudName = _getRawCustomerNameField(cloudR);
    const localName = _getRawCustomerNameField(localR);
    const bestName = (cloudName && cloudName !== 'عميل') ? cloudName : (localName || 'عميل');

    const bestRefundMethod = localR.refundMethod || localR.RefundMethod || cloudR.refundMethod || cloudR.RefundMethod || '';
    const bestRefundReason = localR.refundReason || localR.RefundReason || cloudR.refundReason || cloudR.RefundReason || '';

    const optStatus = getOptimisticReceiptStatus(k1) || getOptimisticReceiptStatus(k2);
    const isRecentLocal = localR._localModifiedAt && (Date.now() - localR._localModifiedAt < 180000);

    let hasPendingSync = (k1 && pendingIds.has(k1)) || (k2 && pendingIds.has(k2));
    syncQueue.forEach(qItem => {
      if(!qItem || qItem.action !== 'saveReceipt') return;
      const d = qItem.data && (qItem.data.data || qItem.data);
      if(!d) return;
      const qId = String(d.ID || d.id || '').trim().toLowerCase();
      const qNum = String(d.ReceiptNumber || d.receiptNumber || '').trim().toLowerCase();
      if((k1 && qId === k1) || (k2 && qNum === k2)){
        hasPendingSync = true;
        // Enrich queued item if it was created from a partial tracked stub so it doesn't wipe cloud fields on sync
        if(bestPhone && !isCustomerPhoneValid(d.CustomerPhone)){
          d.CustomerPhone = bestPhone;
          queueEnriched = true;
        }
        if(bestTitle && !d.CustomerTitle){
          d.CustomerTitle = bestTitle;
          queueEnriched = true;
        }
        if(cloudR.technician && !d.Technician){
          d.Technician = cloudR.technician;
          queueEnriched = true;
        }
        if(cloudR.time && !d.Time){
          d.Time = cloudR.time;
          queueEnriched = true;
        }
      }
    });

    const cloudRev = Number(cloudR._Rev != null ? cloudR._Rev : (cloudR._rev || 0)) || 0;
    const localRev = Number(localR._Rev != null ? localR._Rev : (localR._rev || 0)) || 0;
    const cloudTs = Date.parse(cloudR._UpdatedAt || cloudR.updatedAt || cloudR.UpdatedAt || '') || 0;
    const localTs = Date.parse(localR._UpdatedAt || localR.updatedAt || localR.UpdatedAt || '') || 0;
    const localNewerByVersion = (localRev > cloudRev) || (localRev === cloudRev && localTs > cloudTs && cloudTs > 0);

    if(optStatus || isRecentLocal || hasPendingSync || localNewerByVersion){
      const mergedCustomer = {
        ...(cloudR.customer || {}),
        ...(localR.customer || {}),
        title: bestTitle,
        name: bestName,
        phone: bestPhone,
        email: (localR.customer && localR.customer.email) || (cloudR.customer && cloudR.customer.email) || ''
      };
      const mergedDevice = {
        ...(cloudR.device || {}),
        ...(localR.device || {}),
        serialNumber: (localR.device && localR.device.serialNumber) || (cloudR.device && cloudR.device.serialNumber) || '',
        color: (localR.device && localR.device.color) || (cloudR.device && cloudR.device.color) || '',
        passcode: (localR.device && localR.device.passcode) || (cloudR.device && cloudR.device.passcode) || '',
        accessories: (localR.device && localR.device.accessories && localR.device.accessories !== 'بدون ملحقات')
          ? localR.device.accessories
          : ((cloudR.device && cloudR.device.accessories) || 'بدون ملحقات')
      };
      const bestRev = Math.max(cloudRev, localRev);
      merged.push({
        ...cloudR,
        ...localR,
        id: (String(localR.id || '').startsWith('r_sync_') && cloudR.id) ? cloudR.id : (localR.id || cloudR.id),
        customer: mergedCustomer,
        CustomerPhone: bestPhone || cloudR.CustomerPhone || localR.CustomerPhone || '',
        CustomerTitle: bestTitle || cloudR.CustomerTitle || localR.CustomerTitle || '',
        CustomerName: bestName,
        device: mergedDevice,
        time: localR.time || cloudR.time || '',
        notes: localR.notes || cloudR.notes || '',
        status: optStatus || localR.status || cloudR.status,
        technician: (localR.technician && String(localR.technician).trim()) ? localR.technician : (cloudR.technician || ''),
        updatedAt: localR.updatedAt || cloudR.updatedAt,
        cost: localR.cost != null ? localR.cost : cloudR.cost,
        deposit: localR.deposit != null ? localR.deposit : cloudR.deposit,
        refundMethod: bestRefundMethod,
        RefundMethod: bestRefundMethod,
        refundReason: bestRefundReason,
        RefundReason: bestRefundReason,
        _Rev: bestRev,
        _UpdatedAt: localR._UpdatedAt || localR.updatedAt || cloudR._UpdatedAt || cloudR.updatedAt || '',
        _DeletedAt: '',
        _DeviceId: localR._DeviceId || cloudR._DeviceId || '',
        _localModifiedAt: localR._localModifiedAt
      });
      return;
    }

    // Cloud wins: enrich non-conflicting recovered fields without mutating caller's cloudR
    const needsPhoneFill = bestPhone && (!cloudR.customer || !isCustomerPhoneValid(cloudR.customer.phone));
    const needsRefundFill = (bestRefundMethod && !cloudR.refundMethod && !cloudR.RefundMethod) ||
      (bestRefundReason && !cloudR.refundReason && !cloudR.RefundReason);

    if(needsPhoneFill || needsRefundFill){
      const enriched = { ...cloudR };
      if(needsPhoneFill){
        enriched.customer = {
          ...(cloudR.customer || {}),
          phone: bestPhone,
          title: bestTitle || (cloudR.customer && cloudR.customer.title) || ''
        };
        enriched.CustomerPhone = bestPhone;
      }
      if(bestRefundMethod && !enriched.refundMethod && !enriched.RefundMethod){
        enriched.refundMethod = bestRefundMethod;
        enriched.RefundMethod = bestRefundMethod;
      }
      if(bestRefundReason && !enriched.refundReason && !enriched.RefundReason){
        enriched.refundReason = bestRefundReason;
        enriched.RefundReason = bestRefundReason;
      }
      merged.push(enriched);
      return;
    }

    merged.push(cloudR);
  });

  if(queueEnriched && typeof saveSyncQueue === 'function'){
    saveSyncQueue(syncQueue);
  }

  // Preserve locally created receipts that do not yet exist in cloud (never resurrect tombstoned ones!)
  localReceipts.forEach(localR => {
    if(!localR || _isReceiptTombstoned(localR, tombstoneKeys)) return;
    const k1 = localR.id != null ? String(localR.id).trim().toLowerCase() : '';
    const k2 = localR.receiptNumber != null ? String(localR.receiptNumber).trim().toLowerCase() : '';
    const inCloud = merged.some(m => {
      if(!m) return false;
      const m1 = m.id != null ? String(m.id).trim().toLowerCase() : '';
      const m2 = m.receiptNumber != null ? String(m.receiptNumber).trim().toLowerCase() : '';
      return (k1 && m1 === k1) || (k2 && m2 === k2);
    });
    if(!inCloud){
      merged.push(localR);
    }
  });

  return merged;
}

/**
 * Atomically remaps provisional offline document numbers (e.g. MT-2026-PROV-A1B2-0001)
 * to server-assigned canonical numbers across all financial and operational collections
 * in appState without creating duplicate entries.
 */
function remapProvisionalReferencesInState(appState, aliases){
  const emptyResult = {
    ok: true,
    updatedCount: 0,
    deduplicatedCount: 0,
    collections: {
      receipts: 0,
      invoices: 0,
      payments: 0,
      journalEntries: 0,
      sales: 0,
      quotations: 0,
      returns: 0
    },
    remapped: []
  };
  if(!appState || typeof appState !== 'object' || !aliases) return emptyResult;

  // Normalize aliases input (Array, Map, single alias object, or plain object map)
  const aliasList = [];
  const pushAlias = (prov, canon, entityId) => {
    const p = String(prov || '').trim();
    const c = String(canon || '').trim();
    if(!p || !c || p === c) return;
    aliasList.push({
      provisionalNumber: p,
      canonicalNumber: c,
      entityId: entityId != null ? String(entityId).trim() : ''
    });
  };

  if(_isMapLike(aliases)){
    aliases.forEach((val, key) => {
      if(val && typeof val === 'object'){
        pushAlias(val.provisionalNumber || key, val.canonicalNumber || val.canonical, val.entityId || val.id);
      } else {
        pushAlias(key, val, '');
      }
    });
  } else if(Array.isArray(aliases)){
    aliases.forEach(item => {
      if(item && typeof item === 'object'){
        pushAlias(item.provisionalNumber || item.provisional, item.canonicalNumber || item.canonical, item.entityId || item.id);
      }
    });
  } else if(typeof aliases === 'object'){
    if(aliases.provisionalNumber && aliases.canonicalNumber){
      pushAlias(aliases.provisionalNumber, aliases.canonicalNumber, aliases.entityId || aliases.id);
    } else {
      Object.keys(aliases).forEach(k => {
        const val = aliases[k];
        if(val && typeof val === 'object'){
          pushAlias(val.provisionalNumber || k, val.canonicalNumber || val.canonical, val.entityId || val.id);
        } else {
          pushAlias(k, val, '');
        }
      });
    }
  }

  if(aliasList.length === 0) return emptyResult;

  const exactMap = new Map();
  const entityToAlias = new Map();
  aliasList.forEach(a => {
    exactMap.set(a.provisionalNumber, a.canonicalNumber);
    exactMap.set(a.provisionalNumber.toUpperCase(), a.canonicalNumber);
    if(a.entityId) entityToAlias.set(a.entityId, a);
  });

  const remapExactOrSubstring = (val) => {
    if(typeof val !== 'string' || !val) return { changed: false, value: val };
    const trimmed = val.trim();
    if(exactMap.has(trimmed)){
      return { changed: true, value: exactMap.get(trimmed) };
    }
    const upper = trimmed.toUpperCase();
    if(exactMap.has(upper)){
      return { changed: true, value: exactMap.get(upper) };
    }
    let next = val;
    for(const a of aliasList){
      if(next.includes(a.provisionalNumber)){
        next = next.split(a.provisionalNumber).join(a.canonicalNumber);
      } else if(next.toUpperCase().includes(a.provisionalNumber.toUpperCase())){
        const escaped = a.provisionalNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        next = next.replace(new RegExp(escaped, 'gi'), a.canonicalNumber);
      }
    }
    return { changed: next !== val, value: next };
  };

  const remapFields = (obj, fields) => {
    let touched = false;
    for(const f of fields){
      if(typeof obj[f] === 'string' && obj[f]){
        const res = remapExactOrSubstring(obj[f]);
        if(res.changed){
          obj[f] = res.value;
          touched = true;
        }
      }
    }
    return touched;
  };

  const dedupeByKeys = (list, keyFn) => {
    if(!Array.isArray(list) || list.length <= 1) return { list, removed: 0 };
    const seen = new Map();
    const out = [];
    let removed = 0;
    for(const item of list){
      if(!item || typeof item !== 'object') continue;
      const keys = keyFn(item).filter(Boolean);
      let hitIdx = -1;
      for(const k of keys){
        if(seen.has(k)){
          hitIdx = seen.get(k);
          break;
        }
      }
      if(hitIdx >= 0){
        removed++;
        const prev = out[hitIdx];
        const candRev = Number(item._Rev || item._rev || 0) || 0;
        const prevRev = Number(prev._Rev || prev._rev || 0) || 0;
        if(candRev > prevRev){
          out[hitIdx] = { ...prev, ...item };
        } else {
          out[hitIdx] = { ...item, ...prev };
        }
        keys.forEach(k => seen.set(k, hitIdx));
      } else {
        const idx = out.length;
        out.push(item);
        keys.forEach(k => seen.set(k, idx));
      }
    }
    return { list: out, removed };
  };

  const collections = emptyResult.collections;
  let updatedCount = 0;
  let deduplicatedCount = 0;

  // 1. Receipts
  if(Array.isArray(appState.receipts)){
    appState.receipts.forEach(r => {
      if(!r || typeof r !== 'object') return;
      let changed = remapFields(r, [
        'receiptNumber', 'ReceiptNumber',
        'previousReceiptNumber', 'PreviousReceiptNumber',
        'nextReceiptNumber', 'NextReceiptNumber'
      ]);
      const rId = String(r.id != null ? r.id : (r.ID || '')).trim();
      if(rId && entityToAlias.has(rId)){
        const al = entityToAlias.get(rId);
        if(r.receiptNumber !== al.canonicalNumber){
          r.receiptNumber = al.canonicalNumber;
          changed = true;
        }
        if('ReceiptNumber' in r && r.ReceiptNumber !== al.canonicalNumber){
          r.ReceiptNumber = al.canonicalNumber;
          changed = true;
        }
      }
      if(changed){
        collections.receipts++;
        updatedCount++;
      }
    });
    const dedup = dedupeByKeys(appState.receipts, (r) => [
      r.id != null ? ('id:' + String(r.id).trim().toLowerCase()) : '',
      r.ID != null ? ('id:' + String(r.ID).trim().toLowerCase()) : '',
      (r.receiptNumber || r.ReceiptNumber) ? ('num:' + String(r.receiptNumber || r.ReceiptNumber).trim().toLowerCase()) : ''
    ]);
    appState.receipts = dedup.list;
    deduplicatedCount += dedup.removed;
  }

  // 2. Invoices
  if(Array.isArray(appState.invoices)){
    appState.invoices.forEach(inv => {
      if(!inv || typeof inv !== 'object') return;
      let changed = remapFields(inv, [
        'InvoiceNumber', 'invoiceNumber',
        'ReferenceID', 'referenceId',
        'ReceiptNumber', 'receiptNumber',
        'Notes', 'Description'
      ]);
      const invId = String(inv.ID != null ? inv.ID : (inv.id || '')).trim();
      if(invId && entityToAlias.has(invId)){
        const al = entityToAlias.get(invId);
        if(inv.InvoiceNumber && inv.InvoiceNumber !== al.canonicalNumber){
          inv.InvoiceNumber = al.canonicalNumber;
          changed = true;
        }
        if(inv.invoiceNumber && inv.invoiceNumber !== al.canonicalNumber){
          inv.invoiceNumber = al.canonicalNumber;
          changed = true;
        }
      }
      if(changed){
        collections.invoices++;
        updatedCount++;
      }
    });
    const dedup = dedupeByKeys(appState.invoices, (inv) => [
      (inv.ID || inv.id) ? ('id:' + String(inv.ID || inv.id).trim().toLowerCase()) : '',
      (inv.InvoiceNumber || inv.invoiceNumber) ? ('num:' + String(inv.InvoiceNumber || inv.invoiceNumber).trim().toLowerCase()) : ''
    ]);
    appState.invoices = dedup.list;
    deduplicatedCount += dedup.removed;
  }

  // 3. Payments
  if(Array.isArray(appState.payments)){
    appState.payments.forEach(p => {
      if(!p || typeof p !== 'object') return;
      const changed = remapFields(p, [
        'ReceiptID', 'receiptId',
        'ReceiptNumber', 'receiptNumber',
        'InvoiceNumber', 'invoiceNumber',
        'Note', 'note'
      ]);
      if(changed){
        collections.payments++;
        updatedCount++;
      }
    });
    const dedup = dedupeByKeys(appState.payments, (p) => [
      (p.ID || p.id) ? ('id:' + String(p.ID || p.id).trim().toLowerCase()) : ''
    ]);
    appState.payments = dedup.list;
    deduplicatedCount += dedup.removed;
  }

  // 4. Journal Entries
  if(Array.isArray(appState.journalEntries)){
    appState.journalEntries.forEach(je => {
      if(!je || typeof je !== 'object') return;
      let changed = remapFields(je, [
        'ReferenceID', 'referenceId',
        'EntryNumber', 'entryNumber',
        'IdempotencyKey', 'idempotencyKey',
        'Description', 'description'
      ]);

      let linesChanged = false;
      if(Array.isArray(je.Lines)){
        je.Lines.forEach(l => {
          if(l && typeof l === 'object' && remapFields(l, ['Notes', 'notes', 'Description', 'description'])){
            linesChanged = true;
          }
        });
      }
      if(Array.isArray(je.lines)){
        je.lines.forEach(l => {
          if(l && typeof l === 'object' && remapFields(l, ['Notes', 'notes', 'Description', 'description'])){
            linesChanged = true;
          }
        });
      }
      if(linesChanged){
        changed = true;
        if(typeof je.LinesJSON === 'string'){
          je.LinesJSON = JSON.stringify(Array.isArray(je.Lines) ? je.Lines : je.lines);
        }
      } else if(typeof je.LinesJSON === 'string' && je.LinesJSON){
        const ljRes = remapExactOrSubstring(je.LinesJSON);
        if(ljRes.changed){
          je.LinesJSON = ljRes.value;
          changed = true;
        }
      }

      if(changed){
        collections.journalEntries++;
        updatedCount++;
      }
    });

    const beforeLen = appState.journalEntries.length;
    if(typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.deduplicateJournalEntries === 'function'){
      appState.journalEntries = FinanceEngine.deduplicateJournalEntries(appState.journalEntries);
    } else {
      const dedup = dedupeByKeys(appState.journalEntries, (je) => [
        (je.ID || je.id || je.Id) ? ('id:' + String(je.ID || je.id || je.Id).trim().toLowerCase()) : '',
        (je.IdempotencyKey || je.idempotencyKey) ? ('ik:' + String(je.IdempotencyKey || je.idempotencyKey).trim().toUpperCase()) : ''
      ]);
      appState.journalEntries = dedup.list;
    }
    deduplicatedCount += Math.max(0, beforeLen - appState.journalEntries.length);
  }

  // 5. Sales
  if(Array.isArray(appState.sales)){
    appState.sales.forEach(s => {
      if(!s || typeof s !== 'object') return;
      const changed = remapFields(s, [
        'SaleNumber', 'saleNumber',
        'InvoiceNumber', 'invoiceNumber',
        'ReceiptNumber', 'receiptNumber',
        'ReferenceID', 'referenceId',
        'Notes', 'ItemsSummary'
      ]);
      if(changed){
        collections.sales++;
        updatedCount++;
      }
    });
    const dedup = dedupeByKeys(appState.sales, (s) => [
      (s.ID || s.id) ? ('id:' + String(s.ID || s.id).trim().toLowerCase()) : '',
      (s.SaleNumber || s.saleNumber) ? ('num:' + String(s.SaleNumber || s.saleNumber).trim().toLowerCase()) : ''
    ]);
    appState.sales = dedup.list;
    deduplicatedCount += dedup.removed;
  }

  // 6. Quotations
  if(Array.isArray(appState.quotations)){
    appState.quotations.forEach(q => {
      if(!q || typeof q !== 'object') return;
      const changed = remapFields(q, [
        'QuotationNumber', 'quotationNumber',
        'InvoiceNumber', 'invoiceNumber',
        'ReceiptNumber', 'receiptNumber',
        'ReferenceID', 'referenceId',
        'Notes'
      ]);
      if(changed){
        collections.quotations++;
        updatedCount++;
      }
    });
    const dedup = dedupeByKeys(appState.quotations, (q) => [
      (q.ID || q.id) ? ('id:' + String(q.ID || q.id).trim().toLowerCase()) : '',
      (q.QuotationNumber || q.quotationNumber) ? ('num:' + String(q.QuotationNumber || q.quotationNumber).trim().toLowerCase()) : ''
    ]);
    appState.quotations = dedup.list;
    deduplicatedCount += dedup.removed;
  }

  // 7. Returns
  if(Array.isArray(appState.returns)){
    appState.returns.forEach(ret => {
      if(!ret || typeof ret !== 'object') return;
      const changed = remapFields(ret, [
        'ReturnNumber', 'returnNumber',
        'SaleID', 'saleId',
        'SaleNumber', 'saleNumber',
        'ReceiptNumber', 'receiptNumber',
        'InvoiceNumber', 'invoiceNumber',
        'ReferenceID', 'referenceId',
        'Notes', 'Reason'
      ]);
      if(changed){
        collections.returns++;
        updatedCount++;
      }
    });
    const dedup = dedupeByKeys(appState.returns, (ret) => [
      (ret.ID || ret.id) ? ('id:' + String(ret.ID || ret.id).trim().toLowerCase()) : '',
      (ret.ReturnNumber || ret.returnNumber) ? ('num:' + String(ret.ReturnNumber || ret.returnNumber).trim().toLowerCase()) : ''
    ]);
    appState.returns = dedup.list;
    deduplicatedCount += dedup.removed;
  }

  return {
    ok: true,
    updatedCount,
    deduplicatedCount,
    collections,
    remapped: aliasList
  };
}

if(typeof window !== 'undefined'){
  window.receiptToRow = receiptToRow;
  window.rowToReceipt = rowToReceipt;
  window.markReceiptOptimisticallyUpdated = markReceiptOptimisticallyUpdated;
  window.getOptimisticReceiptStatus = getOptimisticReceiptStatus;
  window.mergeCloudReceiptsWithLocal = mergeCloudReceiptsWithLocal;
  window.remapProvisionalReferencesInState = remapProvisionalReferencesInState;
}


/* Settings Cache Sanitizer (strips sensitive API keys before disk persistence) */
function sanitizeSettingsForCache(settingsObj) {
  const copy = JSON.parse(JSON.stringify(settingsObj || {}));
  if (copy.gemini) {
    if (typeof copy.gemini === 'string') {
      try {
        const g = JSON.parse(copy.gemini);
        if (g && typeof g === 'object') {
          delete g.apiKey;
          copy.gemini = JSON.stringify(g);
        }
      } catch (e) {
        delete copy.gemini;
      }
    } else if (typeof copy.gemini === 'object') {
      delete copy.gemini.apiKey;
    }
  }
  return copy;
}
if (typeof window !== 'undefined') window.sanitizeSettingsForCache = sanitizeSettingsForCache;

/* Entity Loaders */
async function loadSettings(){
  let s = {};
  try {
    const raw = await apiGet('getSettings');
    if (raw && !Array.isArray(raw) && typeof raw === 'object') {
      s = raw;
    }
  } catch(e){
    console.warn('[loadSettings] Failed to fetch remote settings:', e.message);
  }
  if(!state.settings) state.settings = {};

  // Parse JSON fields if they come as string from Google Sheets / remote
  ['printers', 'pos', 'knownWindowsPrinters', 'waTemplates', 'brands', 'commonFaults'].forEach(k => {
    if(s[k] && typeof s[k] === 'string'){
      try { s[k] = JSON.parse(s[k]); } catch(e){ console.warn(`[loadSettings] Invalid JSON for ${k}:`, e.message); }
    }
  });

  // Restore persistent local printer configuration if remote has none or is offline
  try {
    const localPrn = localStorage.getItem('microerp_printers_settings');
    if(localPrn){
      const parsedPrn = JSON.parse(localPrn);
      s.printers = { ...(s.printers || {}), ...parsedPrn };
    }
    const localKnown = localStorage.getItem('microerp_known_printers');
    if(localKnown){
      const parsedKnown = JSON.parse(localKnown);
      if(!Array.isArray(s.knownWindowsPrinters) || s.knownWindowsPrinters.length === 0){
        s.knownWindowsPrinters = parsedKnown;
      }
    }
  } catch(e){ console.warn('[loadSettings] Local printer restore failed:', e.message); }

  if (Object.keys(s).length > 0 && !('gemini' in s) && state.settings.gemini) {
    delete state.settings.gemini;
  }
  state.settings = { ...state.settings, ...s };
  if(!state.settings.shopName) state.settings.shopName = 'صيانة ميكروتك';
  setCache('settings', sanitizeSettingsForCache(state.settings));
  return state.settings;
}

async function saveSettingRemote(key, value){
  if(!state.settings) state.settings = {};
  state.settings[key] = value;
  setCache('settings', sanitizeSettingsForCache(state.settings));

  // Dedicated permanent local storage backups
  if(key === 'printers'){
    try { localStorage.setItem('microerp_printers_settings', typeof value === 'string' ? value : JSON.stringify(value)); } catch(e){}
  }
  if(key === 'knownWindowsPrinters'){
    try { localStorage.setItem('microerp_known_printers', typeof value === 'string' ? value : JSON.stringify(value)); } catch(e){}
  }

  if (key === 'gemini') {
    return apiPostDirect('saveSetting', { key, value });
  }
  return apiPost('saveSetting', {key, value});
}

function getReceiptPayments(r){
  if(!r) return [];
  const targetId = typeof r === 'object' ? String(r.id||'').trim() : String(r).trim();
  const targetNum = typeof r === 'object' && r.receiptNumber ? String(r.receiptNumber).trim() : '';
  return (state.payments||[]).filter(p => {
    const pId = String(p.ReceiptID||'').trim();
    return (targetId && pId === targetId) || (targetNum && pId === targetNum);
  });
}

async function loadPayments(receiptId){
  if(receiptId){
    return getReceiptPayments(receiptId);
  }
  const rows = await apiGet('getPayments');
  if(Array.isArray(rows)){
    state.payments = rows;
    setCache('payments', rows);
  }
  return state.payments;
}
// Dedup guard map to prevent duplicate payments within 15 seconds
const _recentPaymentGuards = new Map();

async function savePaymentRemote(receiptId, amount, note, paymentMethod){
  const payMethod = paymentMethod || 'نقدي (كاش)';
  const numAmt = Number(amount);
  const guardKey = `${String(receiptId).trim()}_${numAmt}_${payMethod}_${String(note||'').trim()}`;
  const now = Date.now();
  if(_recentPaymentGuards.has(guardKey) && (now - _recentPaymentGuards.get(guardKey)) < 15000){
    console.warn(`[savePaymentRemote] Duplicate payment suppressed for guardKey: ${guardKey}`);
    return { ok: true, duplicateSuppressed: true };
  }
  _recentPaymentGuards.set(guardKey, now);

  const nowDate = new Date();
  const dateStr = (typeof localDateStr === 'function') ? localDateStr() : nowDate.toISOString().slice(0,10);
  const timeStr = (typeof localTimeStr === 'function') ? localTimeStr() : nowDate.toTimeString().slice(0, 8);
  const clientRef = `pay_${receiptId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const payment = {
    ID: 'p_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    ClientRef: clientRef,
    ReceiptID: receiptId,
    Date: dateStr,
    Time: timeStr,
    Amount: numAmt,
    Note: note || '',
    By: state.user ? state.user.name : 'نظام',
    PaymentMethod: payMethod,
    ShiftID: state.activeShift ? state.activeShift.id : ''
  };
  state.payments.push(payment);
  setCache('payments', state.payments);
  recordAuditLog('تحصيل دفعة مالية', 'الخزينة', `تحصيل دفعة بقيمة ${amount} ج.م للإيصال (${receiptId}) - طريقة الدفع: ${payMethod} - البيان: ${note||'دفعة'}`, receiptId);
  
  // Auto Journal Entry: Route debit account based on payment method
  const pLow = String(payMethod).toLowerCase();
  const isCredit = pLow.includes('آجل') || pLow.includes('اجل') || pLow.includes('credit');
  const isBankOrWallet = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('instapay') || pLow.includes('محفظ') || pLow.includes('فودافون') || pLow.includes('vodafone');
  
  const debitAccCode = isCredit ? '1103' : (isBankOrWallet ? '1102' : '1101');
  const debitAccName = isCredit ? 'العملاء والمدينون' : (isBankOrWallet ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)');

  // F2: Determine credit account based on delivery status
  // Deposits prior to delivery are liabilities (2102). Debt settlements after delivery clear receivables (1103).
  // Payments NEVER credit 4101 directly to prevent revenue duplication.
  const rPayment = (state.receipts||[]).find(x => String(x.id) === String(receiptId) || String(x.receiptNumber) === String(receiptId));
  const isDeliveredPayment = rPayment && (rPayment.status === 'تم التسليم' || rPayment.status === 'delivered');
  const creditAccCode = isDeliveredPayment ? '1103' : '2102';
  const creditAccName = isDeliveredPayment ? 'العملاء والمدينون' : 'أمانات ومقدمات عملاء الصيانة';
  const rNumPayment = rPayment ? (rPayment.receiptNumber || rPayment.id) : receiptId;
  const paymentDesc = isDeliveredPayment
    ? `سداد مديونية صيانة [${payMethod}] (${note || 'سداد متبقي'}) - إيصال #${rNumPayment}`
    : `تحصيل دفعة مقدمة صيانة [${payMethod}] (${note || 'مقدم صيانة'}) - إيصال #${rNumPayment}`;

  recordAutoJournalEntry(
    paymentDesc,
    'Receipt_Payment',
    payment.ID,
    [
      {AccountCode: debitAccCode, AccountName: debitAccName, Debit: numAmt, Credit: 0, Notes: `تحصيل عبر ${payMethod}`},
      {AccountCode: creditAccCode, AccountName: creditAccName, Debit: 0, Credit: numAmt, Notes: isDeliveredPayment ? `سداد مديونية إيصال #${rNumPayment}` : `دفعة مقدمة إيصال #${rNumPayment}`}
    ]
  ).catch(e => { console.warn('[savePaymentRemote] Auto journal error:', e.message); });
  return apiPost('savePayment', {id: payment.ID, clientRef: payment.ClientRef, receiptId, amount: payment.Amount, note: payment.Note, paymentMethod: payMethod, date: payment.Date, time: payment.Time, shiftId: payment.ShiftID, user: payment.By});
}

async function deletePaymentRemote(paymentId){
  if(!state.user) throw new Error('يجب تسجيل الدخول لتنفيذ عملية حذف الدفعة');
  const p = (state.payments||[]).find(x => String(x.ID) === String(paymentId));
  if(!p) return { ok: false, error: 'الدفعة غير موجودة' };
  
  // 1. Remove from state.payments and update cache
  state.payments = state.payments.filter(x => String(x.ID) !== String(paymentId));
  setCache('payments', state.payments);

  // 2. Adjust corresponding receipt if it exists
  const r = (state.receipts||[]).find(x => String(x.id) === String(p.ReceiptID) || String(x.receiptNumber) === String(p.ReceiptID));
  if(r){
    const totalDue = getReceiptTotalDue(r);
    r.deposit = Math.max(0, Number(r.deposit || 0) - Number(p.Amount || 0));
    if(r.deposit < totalDue){
      r.paid = false;
    }
    setCache('receipts', state.receipts);
    try { await saveReceiptRemote(r); } catch(e){ console.warn('[deletePaymentRemote] Receipt sync warning:', e.message); }
  }

  // 3. Reverse Auto-Journal Entry (F2: Reversal routes to 2102 or 1103 - NEVER 4101)
  const payMethod = p.PaymentMethod || 'نقدي (كاش)';
  const pLow = String(payMethod).toLowerCase();
  const isCredit = pLow.includes('آجل') || pLow.includes('اجل') || pLow.includes('credit');
  const isBankOrWallet = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('instapay') || pLow.includes('محفظ') || pLow.includes('فودافون') || pLow.includes('vodafone');
  const debitAccCode = isCredit ? '1103' : (isBankOrWallet ? '1102' : '1101');
  const debitAccName = isCredit ? 'العملاء والمدينون' : (isBankOrWallet ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)');

  const isDelivered = r && (r.status === 'تم التسليم' || r.status === 'delivered');
  const origCreditCode = isDelivered ? '1103' : '2102';
  const origCreditName = isDelivered ? 'العملاء والمدينون' : 'أمانات ومقدمات عملاء الصيانة';

  recordAutoJournalEntry(
    `إلغاء / عكس تحصيل صيانة [${payMethod}] (${p.Note || 'دفعة إيصال'})`,
    'Receipt_Payment_Void',
    p.ID || p.ReceiptID,
    [
      {AccountCode: origCreditCode, AccountName: origCreditName, Debit: Number(p.Amount), Credit: 0, Notes: `عكس تحصيل دفعة صيانة: ${p.ReceiptID}`},
      {AccountCode: debitAccCode, AccountName: debitAccName, Debit: 0, Credit: Number(p.Amount), Notes: `عكس تحصيل عبر ${payMethod}`}
    ]
  ).catch(e => { console.warn('[deletePaymentRemote] Reversal journal error:', e.message); });

  recordAuditLog('حذف دفعة مالية', 'الخزينة', `تم حذف دفعة بقيمة ${p.Amount} ج.م للإيصال (${p.ReceiptID}) بواسطة ${state.user.name} وتصحيح رصيد الخزينة والإيصال`, p.ReceiptID);

  // 4. Send to backend
  return apiPost('deletePayment', { id: p.ID, receiptId: p.ReceiptID, amount: p.Amount, date: p.Date, role: state.user.role });
}

function detectDuplicatePayments(payments = state.payments || []){
  const seen = new Map();
  const duplicates = [];
  (payments || []).forEach(p => {
    const key = `${String(p.ReceiptID||'').trim()}_${Number(p.Amount||0)}_${String(p.Date||'').slice(0,10)}_${String(p.Note||'').trim()}_${String(p.PaymentMethod||'').trim()}`;
    if(seen.has(key)){
      duplicates.push({ original: seen.get(key), duplicate: p });
    } else {
      seen.set(key, p);
    }
  });
  return duplicates;
}

function openDuplicatePaymentsReviewModal(onDone){
  const duplicates = detectDuplicatePayments(state.payments || []);
  if(!duplicates.length){
    showToast('لا توجد أي دفعات مكررة في النظام', 'success');
    return;
  }

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.style.zIndex = '12500';

  function renderContent(){
    const currentDups = detectDuplicatePayments(state.payments || []);
    if(!currentDups.length){
      overlay.remove();
      showToast('تمت معالجة وتدقيق جميع الدفعات بنجاح', 'success');
      if(typeof onDone === 'function') onDone();
      else if(state.currentSection === 'daily') renderDailyJournalPage(document.getElementById('main'));
      else render();
      return;
    }

    overlay.innerHTML = `
      <div class="modal-content" style="max-width:850px;max-height:90vh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid var(--line);padding-bottom:12px;margin-bottom:14px;">
          <div>
            <h3 style="margin:0;font-size:16.5px;font-weight:900;color:var(--ink);display:flex;align-items:center;gap:8px;">
              <span>${getSvgIcon('alert', 18)}</span>
              <span>تدقيق وممراجعة الدفعات المشتبه بتكرارها (Treasury Audit)</span>
            </h3>
            <div style="font-size:12px;color:var(--ink-secondary);margin-top:3px;">
              تم رصد <b>${currentDups.length}</b> دفعة مشتبه بتكرارها لنفس الإيصال والمبلغ والتاريخ.
            </div>
          </div>
          <button class="btn btn-ghost btn-xs" id="closeDupRevModal" style="font-size:18px;line-height:1;">&times;</button>
        </div>

        <div style="background:#fffbeb;border:1.5px solid #fde68a;border-radius:6px;padding:12px 14px;margin-bottom:16px;font-size:12px;color:#92400e;line-height:1.5;">
          <b>⚠️ تنبيه الرقابة المالية:</b> بعض المعاملات قد تمثل أقساطاً متعددة حقيقية سددها العميل في نفس اليوم بنفس القيمة (كأقساط صيانة مجزأة). لن يتم حذف أي دفعة تلقائياً. راجع تفاصيل كل دفعة بالجدول أدناه واحذف فقط ما تتأكد أنه تكرار غير مقصود.
        </div>

        <div class="table-wrap" style="margin-bottom:16px;">
          <table style="width:100%;font-size:11.5px;">
            <thead>
              <tr style="background:#f1f5f9;color:#334155;">
                <th style="padding:6px 10px;text-align:right;">الإيصال</th>
                <th style="padding:6px 10px;text-align:center;">المبلغ</th>
                <th style="padding:6px 10px;text-align:center;">التاريخ والوقت</th>
                <th style="padding:6px 10px;text-align:center;">الوسيلة</th>
                <th style="padding:6px 10px;text-align:right;">البيان</th>
                <th style="padding:6px 10px;text-align:center;">المسؤول</th>
                <th style="padding:6px 10px;text-align:center;width:120px;">الإجراء</th>
              </tr>
            </thead>
            <tbody>
              ${currentDups.map((d, idx) => {
                const orig = d.original;
                const dup = d.duplicate;
                return `
                  <tr style="background:#f8fafc;border-top:1.5px solid #cbd5e1;">
                    <td style="padding:6px 10px;font-weight:700;">
                      <span class="badge" style="background:#dbeafe;color:#1e40af;margin-left:4px;">الأصلية</span>
                      #${escapeHtml(orig.ReceiptID)}
                    </td>
                    <td style="padding:6px 10px;text-align:center;" class="mono font-bold">${Number(orig.Amount).toLocaleString()} ج.م</td>
                    <td style="padding:6px 10px;text-align:center;" class="mono">${escapeHtml(orig.Date)} ${escapeHtml(orig.Time || '')}</td>
                    <td style="padding:6px 10px;text-align:center;">${escapeHtml(orig.PaymentMethod || 'نقدي')}</td>
                    <td style="padding:6px 10px;">${escapeHtml(orig.Note || '-')}</td>
                    <td style="padding:6px 10px;text-align:center;">${escapeHtml(orig.By || '-')}</td>
                    <td style="padding:6px 10px;text-align:center;color:#059669;font-weight:700;">احتفاظ</td>
                  </tr>
                  <tr style="background:#fef2f2;border-bottom:1.5px solid #fca5a5;">
                    <td style="padding:6px 10px;font-weight:700;">
                      <span class="badge" style="background:#fee2e2;color:#991b1b;margin-left:4px;">المكررة المشتبه بها</span>
                      #${escapeHtml(dup.ReceiptID)}
                    </td>
                    <td style="padding:6px 10px;text-align:center;" class="mono font-bold" style="color:#b91c1c;">${Number(dup.Amount).toLocaleString()} ج.م</td>
                    <td style="padding:6px 10px;text-align:center;" class="mono">${escapeHtml(dup.Date)} ${escapeHtml(dup.Time || '')}</td>
                    <td style="padding:6px 10px;text-align:center;">${escapeHtml(dup.PaymentMethod || 'نقدي')}</td>
                    <td style="padding:6px 10px;">${escapeHtml(dup.Note || '-')}</td>
                    <td style="padding:6px 10px;text-align:center;">${escapeHtml(dup.By || '-')}</td>
                    <td style="padding:6px 10px;text-align:center;">
                      <button class="btn btn-xs btn-red delete-dup-btn" data-pid="${escapeHtml(dup.ID)}" style="font-size:11px;padding:3px 8px;">
                        ${getSvgIcon('trash', 12)} حذف المكررة
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn btn-ghost" id="closeDupRevModalBtn">إغلاق</button>
        </div>
      </div>
    `;

    overlay.querySelector('#closeDupRevModal').onclick = () => overlay.remove();
    overlay.querySelector('#closeDupRevModalBtn').onclick = () => overlay.remove();

    overlay.querySelectorAll('.delete-dup-btn').forEach(btn => {
      btn.onclick = async () => {
        const pid = btn.dataset.pid;
        const ok = await openConfirmModal({
          title: 'حذف دفعة مكررة',
          message: `هل أنت متأكد من حذف هذه الدفعة المكررة (#${pid})؟\nسيتم تصحيح رصيد الخزينة والإيصال فوراً.`,
          confirmText: 'حذف',
          confirmClass: 'btn-danger',
          icon: 'trash'
        });
        if(!ok) return;
        btn.disabled = true;
        btn.textContent = 'جارٍ الحذف...';
        try {
          await deletePaymentRemote(pid);
          showToast('تم حذف الدفعة المكررة بنجاح', 'success');
          renderContent();
        } catch(e) {
          showToast('فشل حذف الدفعة: ' + (e.message || e), 'error');
          btn.disabled = false;
        }
      };
    });
  }

  document.body.appendChild(overlay);
  renderContent();
}
window.openDuplicatePaymentsReviewModal = openDuplicatePaymentsReviewModal;

async function cleanDuplicatePayments(){
  // Safe redirect to interactive review modal instead of silent blind auto-deletion [F11-f]
  return openDuplicatePaymentsReviewModal();
}

async function loadInventory(){
  const rows = await apiGet('getInventory');
  setCache('inventory', rows);
  return rows;
}
async function saveInventoryItemRemote(item){
  if(!item.ID) item.ID = 'inv_' + Date.now();
  const idx = state.inventory.findIndex(x=>x.ID===item.ID);
  if(idx>-1) state.inventory[idx] = item; else state.inventory.push(item);
  setCache('inventory', state.inventory);
  recordAuditLog('حفظ صنف مخزن', 'المخزن', `تسجيل / تعديل صنف بالمخزن: (${item.Name}) - الكمية: ${item.Quantity} - سعر البيع: ${item.SellPrice} ج.م`, item.ID);
  return apiPost('saveInventoryItem', {data:item});
}
async function deleteInventoryItemRemote(id){
  if(!state.user) throw new Error('يجب تسجيل الدخول لحذف صنف من المخزن');
  const prev = [...(state.inventory || [])];
  state.inventory = state.inventory.filter(x=>x.ID!==id);
  setCache('inventory', state.inventory);
  try {
    return await apiPost('deleteInventoryItem', {id, role: state.user.role});
  } catch (e) {
    state.inventory = prev;
    setCache('inventory', state.inventory);
    throw e;
  }
}
async function deleteItemRemote(id){
  return deleteInventoryItemRemote(id);
}
async function adjustInventoryQtyRemote(id, delta){
  const it = state.inventory.find(x=>x.ID===id);
  if(it) it.Quantity = Number(it.Quantity||0) + Number(delta);
  setCache('inventory', state.inventory);
  recordAuditLog('تعديل رصيد صنف', 'المخزن', `تعديل رصيد الصنف (${it ? it.Name : id}) بفارق (${delta}) - الرصيد الجديد: ${it ? it.Quantity : '-'}`, id);
  return apiPost('adjustInventoryQty', {id, delta});
}

async function loadSales(){
  const rows = await apiGet('getSales');
  setCache('sales', rows);
  return rows;
}
async function saveSaleRemote(itemsSummary, itemsJson, total, customerName, customerPhone, paymentMethod, amountPaid, itemsList = [], taxAmount = 0, changeDue = null, splits = [], allowNegativeStock = false, extraOpts = null){
  const now = new Date();
  const dateStr = (typeof localDateStr === 'function') ? localDateStr() : now.toISOString().slice(0,10);
  const timeStr = (typeof localTimeStr === 'function') ? localTimeStr() : now.toTimeString().slice(0, 8);
  const finalPaid = amountPaid != null ? Number(amountPaid) : Number(total || 0);
  const finalChangeDue = changeDue != null ? Number(changeDue) : Math.max(0, round2(finalPaid - Number(total || 0)));
  const splitsJson = (Array.isArray(splits) && splits.length > 0) ? JSON.stringify(splits) : '';
  const optsObj = (extraOpts && typeof extraOpts === 'object') ? extraOpts : {};
  const supervisorAuthToken = typeof extraOpts === 'string'
    ? extraOpts
    : (optsObj.supervisorAuthToken || '');
  const clientRef = optsObj.clientRef || ((typeof generateUUID === 'function')
    ? generateUUID()
    : ('uuid_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11)));

  const sale = {
    ID: optsObj.id || ('sale_' + Date.now()),
    ClientRef: clientRef,
    Date: dateStr,
    Time: timeStr,
    ItemsSummary: itemsSummary,
    ItemsJSON: itemsJson||'',
    SplitsJSON: splitsJson,
    Total: Number(total||0),
    TaxAmount: Math.max(0, Number(taxAmount||0)),
    PaymentMethod: paymentMethod||'نقدي',
    AmountPaid: finalPaid,
    ChangeDue: finalChangeDue,
    CustomerName: customerName||'',
    CustomerPhone: customerPhone||'',
    By: state.user ? state.user.name : 'نظام',
    ShiftID: state.activeShift ? state.activeShift.id : ''
  };
  state.sales.push(sale);
  setCache('sales', state.sales);

  // Auto-ensure customer is in directory if non-walk-in
  if(customerName && customerName !== 'عميل زائر' && customerName !== 'عميل' && customerName !== 'زبون'){
    const cPhone = (customerPhone || '').trim();
    const cNameLow = customerName.trim().toLowerCase();
    const existing = (state.customers || []).find(c => {
      if(cPhone && cPhone !== '0000000000' && c.phone === cPhone) return true;
      if((c.name||'').trim().toLowerCase() === cNameLow) return true;
      return false;
    });
    if(!existing){
      const newC = { title: '', name: customerName.trim(), phone: cPhone, email: '', taxNumber: '', address: '' };
      state.customers.push(newC);
      setCache('customers', state.customers);
      try { saveCustomerRemote(newC); } catch(e){}
    } else if(cPhone && cPhone !== '0000000000' && (!existing.phone || existing.phone === '0000000000')){
      existing.phone = cPhone;
      setCache('customers', state.customers);
      try { saveCustomerRemote(existing); } catch(e){}
    }
  }

  recordAuditLog('مبيعات كاشير POS', 'مبيعات', `فاتورة مبيعات POS بقيمة ${total} ج.م للعميل (${customerName||'عميل زائر'}) - الأصناف: ${itemsSummary}`, sale.ID);

  // Calculate Cost of Goods Sold (COGS) using costAtSale [F4]
  let zeroCostFound = false;
  const zeroCostItems = [];
  const cogsAmount = (itemsList || []).reduce((s, c) => {
    if (c.itemId && String(c.itemId).startsWith('srv_')) return s;
    const invItem = (state.inventory || []).find(x => String(x.ID) === String(c.itemId || c.id));
    const buyPrice = Number(c.costAtSale != null ? c.costAtSale : (c.purchasePrice != null ? c.purchasePrice : (invItem ? invItem.PurchasePrice : 0))) || 0;
    if (buyPrice <= 0 && c.itemId && !String(c.itemId).startsWith('srv_')) {
      zeroCostFound = true;
      zeroCostItems.push(c.name || (invItem ? invItem.Name : c.itemId));
    }
    return s + round2(buyPrice * Number(c.qty || 1));
  }, 0);

  if (zeroCostFound) {
    recordAuditLog('تحذير تكلفة المخزون', 'المخزن', `أصناف مباعة بدون سعر تكلفة مسجل: (${zeroCostItems.join('، ')}) في فاتورة #${sale.ID} - يرجى مراجعة وتحديث أسعار التكلفة بالمخزن`, sale.ID);
  }

  // F3: Dual Journal Entry: 1) Cash & Net Revenue + VAT  2) COGS & Inventory Asset
  const taxAmt = Math.max(0, Number(taxAmount || 0));
  const netRevenue = Math.max(0, Math.round((Number(total) - taxAmt) * 100) / 100);
  const numTotal = Number(total || 0);
  const paidClamped = Math.min(numTotal, Math.max(0, round2(finalPaid - finalChangeDue)));
  const remainingCredit = Math.max(0, round2(numTotal - paidClamped));

  // Update customer debt if credit remains (excluding employee purchases which are tracked separately in 1107) [U11]
  const isEmployeeCreditSale = String(paymentMethod || '').toLowerCase().includes('موظف') || 
                               String(paymentMethod || '').toLowerCase().includes('employee') ||
                               (Array.isArray(splits) && splits.some(s => String(s.methodId||'').includes('employee') || String(s.methodId||'').includes('موظف')));

  // Snapshot customer debt for atomic rollback on server rejection
  let _prevCustRef = null;
  let _prevCustDebt = null;
  if (!isEmployeeCreditSale && remainingCredit > 0.005 && customerName && customerName !== 'عميل زائر') {
    const cust = (state.customers || []).find(c => (c.name || '').trim().toLowerCase() === customerName.trim().toLowerCase());
    if (cust) {
      _prevCustRef = cust;
      _prevCustDebt = cust.Debt;
      cust.Debt = round2(Number(cust.Debt || 0) + remainingCredit);
      setCache('customers', state.customers);
    }
  }

  const journalLines = [];

  if (Array.isArray(splits) && splits.length > 0) {
    // Multi-payment split routing [U11]
    let splitSum = 0;
    splits.forEach(s => {
      const sAmt = Number(s.amount || 0);
      if (sAmt <= 0) return;
      splitSum += sAmt;
      const mId = String(s.methodId || '').toLowerCase();
      const isEmpCr = mId === 'employee_credit' || mId === 'employee' || mId.includes('موظف');
      const isCr = mId === 'credit' || mId.includes('آجل') || mId.includes('اجل') || isEmpCr;
      const isBk = mId === 'card' || mId === 'vodafone' || mId === 'instapay' || mId.includes('فيزا') || mId.includes('محفظ') || mId.includes('بنك');
      const accCode = isEmpCr ? '1107' : (isCr ? '1103' : (isBk ? '1102' : '1101'));
      const accName = isEmpCr ? 'مشتريات الموظفين بالآجل' : (isCr ? 'العملاء والمدينون' : (isBk ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)'));
      journalLines.push({
        AccountCode: accCode,
        AccountName: accName,
        Debit: sAmt,
        Credit: 0,
        Notes: `مقبوضات مبيعات [${s.methodName || s.methodId || 'نقدي'}]`
      });
    });

    if (round2(splitSum) < round2(numTotal)) {
      const remainder = round2(numTotal - splitSum);
      const isEmp = splits.some(s => String(s.methodId || '').includes('employee') || String(s.methodId || '').includes('موظف'));
      journalLines.push({
        AccountCode: isEmp ? '1107' : '1103',
        AccountName: isEmp ? 'مشتريات الموظفين بالآجل' : 'العملاء والمدينون',
        Debit: remainder,
        Credit: 0,
        Notes: isEmp ? `متبقي آجل مشتريات موظف (${customerName})` : `متبقي آجل مبيعات POS للعميل (${customerName || 'عميل'})`
      });
    }
  } else {
    // Single payment method routing
    const pLow = String(paymentMethod || '').toLowerCase();
    const isEmpCr = pLow === 'employee_credit' || pLow.includes('موظف') || pLow.includes('employee');
    const isBankOrWallet = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('instapay') || pLow.includes('محفظ') || pLow.includes('فودافون') || pLow.includes('vodafone');
    const isCredit = pLow.includes('آجل') || pLow.includes('اجل') || isEmpCr;
    const debitAccCode = isEmpCr ? '1107' : (isCredit ? '1103' : (isBankOrWallet ? '1102' : '1101'));
    const debitAccName = isEmpCr ? 'مشتريات الموظفين بالآجل' : (isCredit ? 'العملاء والمدينون' : (isBankOrWallet ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)'));

    if (paidClamped > 0 && !isCredit) {
      journalLines.push({
        AccountCode: debitAccCode,
        AccountName: debitAccName,
        Debit: paidClamped,
        Credit: 0,
        Notes: `مقبوضات مبيعات [${paymentMethod || 'نقدي'}]`
      });
    }
    if (isCredit) {
      journalLines.push({
        AccountCode: debitAccCode,
        AccountName: debitAccName,
        Debit: numTotal,
        Credit: 0,
        Notes: isEmpCr ? `آجل مشتريات موظف (${customerName})` : `آجل مبيعات POS للعميل (${customerName || 'عميل'})`
      });
    } else if (remainingCredit > 0) {
      journalLines.push({
        AccountCode: isEmpCr ? '1107' : '1103',
        AccountName: isEmpCr ? 'مشتريات الموظفين بالآجل' : 'العملاء والمدينون',
        Debit: remainingCredit,
        Credit: 0,
        Notes: isEmpCr ? `متبقي آجل مشتريات موظف (${customerName})` : `متبقي آجل مبيعات POS للعميل (${customerName || 'عميل'})`
      });
    }
  }

  journalLines.push({
    AccountCode: '4102',
    AccountName: 'إيرادات مبيعات بضائع وقطع غيار',
    Debit: 0,
    Credit: netRevenue,
    Notes: itemsSummary
  });

  if(taxAmt > 0){
    journalLines.push({
      AccountCode: '2104',
      AccountName: 'ضريبة القيمة المضافة المستحقة (مخرجات)',
      Debit: 0,
      Credit: taxAmt,
      Notes: `ضريبة مبيعات فاتورة: ${sale.ID}`
    });
  }
  if(cogsAmount > 0){
    journalLines.push(
      {AccountCode: '5102', AccountName: 'تكلفة البضاعة المباعة (POS)', Debit: Number(cogsAmount), Credit: 0, Notes: `تكلفة مبيعات فاتورة: ${sale.ID}`},
      {AccountCode: '1104', AccountName: 'مخزون البضائع وقطع الغيار', Debit: 0, Credit: Number(cogsAmount), Notes: `صرف مخزون أصناف مباعة (${itemsSummary})`}
    );
  }

  // Validate double-entry balance before committing sale journal entry
  const _calcDebit = round2(journalLines.reduce((s, l) => s + Number(l.Debit || 0), 0));
  const _calcCredit = round2(journalLines.reduce((s, l) => s + Number(l.Credit || 0), 0));
  if (typeof FinanceEngine !== 'undefined' && typeof FinanceEngine.validateJournalEntryLines === 'function') {
    const _jeCheck = FinanceEngine.validateJournalEntryLines(journalLines);
    if (!_jeCheck.valid) {
      // Roll back optimistic state mutations before throwing
      state.sales = state.sales.filter(s => s.ID !== sale.ID);
      setCache('sales', state.sales);
      if (_prevCustRef) { _prevCustRef.Debt = _prevCustDebt; setCache('customers', state.customers); }
      throw new Error('قيد المبيعات غير متوازن: ' + _jeCheck.errors.join(' | '));
    }
  } else if (Math.abs(_calcDebit - _calcCredit) > 0.005) {
    state.sales = state.sales.filter(s => s.ID !== sale.ID);
    setCache('sales', state.sales);
    if (_prevCustRef) { _prevCustRef.Debt = _prevCustDebt; setCache('customers', state.customers); }
    throw new Error(`قيد المبيعات غير متوازن: المدين (${_calcDebit}) لا يساوي الدائن (${_calcCredit})`);
  }

  const journalEntryObj = {
    ID: 'je_' + Date.now() + '_' + Math.floor(Math.random()*1000),
    EntryNumber: (typeof getNextJournalEntryNumber === 'function') ? getNextJournalEntryNumber() : ('JE-' + new Date().getFullYear() + '-' + String(Date.now()).slice(-6)),
    Date: sale.Date,
    Description: `فاتورة مبيعات POS [${paymentMethod || 'نقدي'}] (${itemsSummary})`,
    ReferenceType: 'POS_Sale',
    ReferenceID: sale.ID,
    LinesJSON: JSON.stringify(journalLines),
    Lines: journalLines,
    TotalDebit: _calcDebit,
    TotalCredit: _calcCredit,
    By: sale.By
  };
  if(!state.journalEntries) state.journalEntries = [];
  state.journalEntries.push(journalEntryObj);
  setCache('journal', state.journalEntries);

  const salePayload = {
    id: sale.ID,
    clientRef,
    itemsSummary,
    itemsJson,
    splits,
    splitsJson: sale.SplitsJSON,
    allowNegativeStock: !!allowNegativeStock,
    total,
    taxAmount: sale.TaxAmount,
    customerName,
    customerPhone,
    paymentMethod,
    amountPaid: sale.AmountPaid,
    changeDue: sale.ChangeDue,
    shiftId: sale.ShiftID,
    time: sale.Time,
    date: sale.Date,
    user: sale.By,
    items: itemsList.map(c => ({
      itemId: c.itemId || c.id,
      qty: c.qty,
      price: c.price,
      purchasePrice: c.purchasePrice,
      costAtSale: c.costAtSale != null ? c.costAtSale : (c.purchasePrice != null ? c.purchasePrice : 0)
    })),
    journalEntry: journalEntryObj
  };
  if (supervisorAuthToken) {
    salePayload.supervisorAuthToken = supervisorAuthToken;
  }
  try {
    const res = await apiPost('saveSale', salePayload);
    return { sale: (res && res.sale) || sale, queued: !!(res && res.queued), offline: !!(res && res.offline) };
  } catch (err) {
    // Full rollback on server rejection so sales, journalEntries, and customer debt stay consistent
    state.sales = state.sales.filter(s => s.ID !== sale.ID);
    setCache('sales', state.sales);
    state.journalEntries = state.journalEntries.filter(j => j.ID !== journalEntryObj.ID);
    setCache('journal', state.journalEntries);
    if (_prevCustRef) {
      _prevCustRef.Debt = _prevCustDebt;
      setCache('customers', state.customers);
    }
    if (typeof invalidateAccountStatsCache === 'function') invalidateAccountStatsCache();
    throw err;
  }
}

async function loadQuotations(){
  const rows = await apiGet('getQuotations');
  setCache('quotations', rows);
  return rows;
}
async function saveQuotationRemote(q){
  if(!q.ID) q.ID = 'quo_' + Date.now();
  if(!q.Payments) q.Payments = [];
  if(q.PaidAmount == null) q.PaidAmount = q.Payments.reduce((s,p)=>s+Number(p.Amount||0),0);
  
  const idx = state.quotations.findIndex(x => String(x.ID) === String(q.ID));
  if(idx > -1) state.quotations[idx] = q;
  else state.quotations.push(q);
  setCache('quotations', state.quotations);

  // F7: Auto Journal Entry when project/quotation is executed and delivered
  if(q.Status === 'تم التنفيذ والتسليم' || q.Status === 'مكتمل'){
    const total = Number(q.Total || 0);
    if(total > 0 && !(state.journalEntries || []).some(e => e.ReferenceType === 'Quotation_Delivery' && String(e.ReferenceID) === String(q.ID))){
      const depositPaid = Math.min(total, Number(q.PaidAmount || 0));
      const remainingDebt = Math.max(0, total - depositPaid);
      const lines = [];
      if(depositPaid > 0){
        lines.push({ AccountCode: '2102', AccountName: 'أمانات ومقدمات عملاء الصيانة والمشاريع', Debit: depositPaid, Credit: 0, Notes: `تسوية دفعات مقدمة مشروع #${String(q.ID).slice(-8)}` });
      }
      if(remainingDebt > 0){
        lines.push({ AccountCode: '1103', AccountName: 'العملاء والمدينون', Debit: remainingDebt, Credit: 0, Notes: `مستحقات آجل مشروع #${String(q.ID).slice(-8)} (${q.ClientName || ''})` });
      }
      const revAccCode = q.AccountCode || '4103';
      const revAccName = (typeof getAccountName === 'function') 
        ? getAccountName(revAccCode, 'إيرادات تركيب كاميرات وأنظمة') 
        : 'إيرادات تركيب كاميرات وأنظمة';
      const qTaxAmt = Math.max(0, round2(Number(q.TaxAmount || 0)));
      const qNetRev = Math.max(0, round2(total - qTaxAmt));
      lines.push({ AccountCode: revAccCode, AccountName: revAccName, Debit: 0, Credit: qNetRev, Notes: `إيراد تنفيذ مشروع/عرض سعر #${String(q.ID).slice(-8)} (${q.ClientName || ''})` });
      if (qTaxAmt > 0) {
        lines.push({ AccountCode: '2104', AccountName: 'ضريبة القيمة المضافة المستحقة (مخرجات)', Debit: 0, Credit: qTaxAmt, Notes: `ضريبة مخرجات مشروع/عرض سعر #${String(q.ID).slice(-8)}` });
      }

      recordAutoJournalEntry(
        `إثبات إيراد تسليم مشروع/عرض سعر (#${String(q.ID).slice(-8)} - ${q.ClientName || ''})`,
        'Quotation_Delivery',
        q.ID,
        lines
      ).catch(e => console.warn('Quotation delivery journal error:', e));
    }
  }

  try {
    const res = await apiPost('saveQuotation', {data:q});
    return { quotation: (res && res.quotation) || q, queued: !!(res && res.queued), offline: !!(res && res.offline) };
  } catch(e) {
    if (e && e.isServerError) throw e;
    enqueueOfflineTask({ type:'saveQuotation', data: { data: q } });
    return { quotation: q, queued: true, offline: true };
  }
}

async function saveQuotationPaymentRemote(quotationId, amount, note, paymentMethod = 'نقدي (كاش)'){
  const q = state.quotations.find(x => String(x.ID) === String(quotationId));
  if(!q) throw new Error('تعذر العثور على عرض السعر المحدد');
  if(!q.Payments) q.Payments = [];
  const numAmt = round2(Number(amount) || 0);
  if(numAmt <= 0) throw new Error('يرجى إدخال مبلغ صحيح للدفعة');

  // Evaluate delivery status BEFORE mutating quotation status (do NOT recognize revenue solely on full payment!)
  const wasDelivered = (q.Status === 'تم التنفيذ والتسليم' || q.Status === 'مكتمل');
  const payDate = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);
  const payTime = (typeof localTimeStr === 'function') ? localTimeStr() : new Date().toTimeString().slice(0, 8);
  const clientRef = _ensureClientRef({});

  const p = {
    ID: 'qp_' + Date.now() + '_' + Math.floor(Math.random()*1000),
    ClientRef: clientRef,
    QuotationID: quotationId,
    Date: payDate,
    Time: payTime,
    Amount: numAmt,
    PaymentMethod: paymentMethod,
    Note: note || 'دفعة / عربون من حساب عرض السعر',
    By: state.user ? state.user.name : 'نظام'
  };

  q.Payments.push(p);
  q.PaidAmount = round2((Number(q.PaidAmount) || 0) + numAmt);
  if(q.Status === 'معلق') q.Status = 'مقبول / جاري التنفيذ';
  // Keep delivery status decoupled from payment status: mark PaymentStatus separately
  if(q.PaidAmount >= Number(q.Total || 0)) q.PaymentStatus = 'مدفوعة بالكامل';
  else q.PaymentStatus = 'مدفوعة جزئياً';

  // Save to general payments and sync to backend
  if(!state.payments) state.payments = [];
  const generalPay = {
    ID: p.ID,
    ClientRef: clientRef,
    ReceiptID: 'QUOTE_' + String(quotationId).slice(-8),
    Date: p.Date,
    Time: p.Time,
    Amount: p.Amount,
    PaymentMethod: paymentMethod,
    Note: `تحصيل دفعة عرض سعر (${q.ClientName || q.CustomerName || ''}) - ${p.Note}`,
    By: p.By,
    ShiftID: state.activeShift ? state.activeShift.id : ''
  };
  state.payments.push(generalPay);
  setCache('payments', state.payments);

  const pLow = String(paymentMethod || '').toLowerCase();
  const isBank = pLow.includes('بنك') || pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('instapay') || pLow.includes('محفظ') || pLow.includes('فودافون');
  const debitCode = isBank ? '1102' : '1101';
  const debitName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';

  // Pre-delivery payments are customer deposits (2102); post-delivery settle AR (1103)
  const creditCode = wasDelivered ? '1103' : '2102';
  const creditName = wasDelivered ? 'العملاء والمدينون' : 'أمانات ومقدمات عملاء الصيانة والمشاريع';

  await recordAutoJournalEntry(
    `تحصيل دفعة مشروع/عرض سعر (#${String(quotationId).slice(-8)} - ${q.ClientName || q.CustomerName || ''})`,
    'Quotation_Payment',
    p.ID,
    [
      { AccountCode: debitCode, AccountName: debitName, Debit: numAmt, Credit: 0, Notes: p.Note },
      { AccountCode: creditCode, AccountName: creditName, Debit: 0, Credit: numAmt, Notes: `عرض سعر #${String(quotationId).slice(-8)}` }
    ]
  ).catch(e => { console.warn('[saveQuotationPaymentRemote] Auto journal error:', e.message); });

  apiPost('savePayment', {
    id: generalPay.ID,
    clientRef,
    receiptId: generalPay.ReceiptID,
    amount: generalPay.Amount,
    note: generalPay.Note,
    paymentMethod,
    date: generalPay.Date,
    time: generalPay.Time,
    shiftId: generalPay.ShiftID,
    user: generalPay.By
  }).catch(e => { console.warn('[saveQuotationPaymentRemote] Payment sync error:', e.message); });

  await saveQuotationRemote(q);
  return q;
}

function _ensureClientRef(doc) {
  const existing = doc && (doc.clientRef || doc.ClientRef);
  if (existing) return existing;
  return (typeof generateUUID === 'function')
    ? generateUUID()
    : ('uuid_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11));
}

async function saveExpenseRemote(exp){
  if(!exp.ID) exp.ID = 'exp_' + Date.now();
  const clientRef = _ensureClientRef(exp);
  exp.clientRef = clientRef;
  if(!exp.Date) exp.Date = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0,10);
  if(!exp.Time) exp.Time = (typeof localTimeStr === 'function') ? localTimeStr() : new Date().toTimeString().slice(0, 8);
  exp.By = state.user ? state.user.name : 'نظام';
  if(!exp.ShiftID && state.activeShift) exp.ShiftID = state.activeShift.id;
  const idx = state.expenses.findIndex(x=>x.ID===exp.ID);
  if(idx>-1) state.expenses[idx] = exp; else state.expenses.push(exp);
  setCache('expenses', state.expenses);

  // Auto Journal
  const isIncome = exp.Type === 'in' || exp.Type === 'income';
  const isDraw = !isIncome && (exp.Type === 'out' && (exp.Category === 'مسحوبات شخصية' || exp.Category === 'جاري الشركاء' || String(exp.Title||'').includes('مسحوبات')));
  const isPetty = exp.Type === 'petty' || exp.Category === 'بوفيه ونثريات' || exp.Category === 'نثريات';
  const isPosReturn = exp.Category === 'مرتجع مبيعات POS' || exp.AccountCode === '4102-RET' || exp.Type === 'pos_return';
  const isSupplierPayment = exp.Category === 'موردين' || exp.Category === 'الموردين' || exp.Category === 'سداد موردين ومشتريات' || (String(exp.Category||'').includes('مورد')) || exp.Type === 'supplier' || exp.skipAutoJournal || isPosReturn;

  if(isSupplierPayment || isPosReturn || exp.skipAutoJournal){
    // Suppress general operating expense journal entry; handled specifically by the dedicated module (Supplier Payments, POS Returns, etc.)
  } else if(isIncome){
    const pLow = String(exp.PaymentMethod || 'نقدي').toLowerCase();
    const isBank = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('محفظ') || pLow.includes('فودافون');
    const debitCode = isBank ? '1102' : '1101';
    const debitName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
    recordAutoJournalEntry(
      `إيداع وارد: ${exp.Title}`,
      'CashIn',
      exp.ID,
      [
        {AccountCode:debitCode, AccountName:debitName, Debit:Number(exp.Amount), Credit:0, Notes:exp.Title},
        {AccountCode:'4201', AccountName:'إيرادات وأرباح متنوعة وزيادة الجرد', Debit:0, Credit:Number(exp.Amount), Notes:exp.Notes||exp.Title}
      ]
    ).catch(e => {
      console.warn('[saveExpenseRemote] CashIn auto journal failed:', e && e.message ? e.message : e);
      if (typeof showToast === 'function') showToast('تم تسجيل الإيداع ولكن تعذر ترحيل قيد اليومية: ' + ((e && e.message) || e), 'warning', 4500);
    });
  } else if(isDraw){
    const pLow = String(exp.PaymentMethod || 'نقدي').toLowerCase();
    const isBank = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('محفظ') || pLow.includes('فودافون');
    const creditCode = isBank ? '1102' : '1101';
    const creditName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
    recordAutoJournalEntry(
      `منصرف مسحوبات: ${exp.Title}`,
      'CashOut',
      exp.ID,
      [
        {AccountCode:'3103', AccountName:'جاري الشركاء والمسحوبات', Debit:Number(exp.Amount), Credit:0, Notes:exp.Title},
        {AccountCode:creditCode, AccountName:creditName, Debit:0, Credit:Number(exp.Amount), Notes:exp.Notes||exp.Title}
      ]
    ).catch(e => {
      console.warn('[saveExpenseRemote] CashOut auto journal failed:', e && e.message ? e.message : e);
      if (typeof showToast === 'function') showToast('تم تسجيل المسحوبات ولكن تعذر ترحيل قيد اليومية: ' + ((e && e.message) || e), 'warning', 4500);
    });
  } else {
    const expAccCode = EXPENSE_ACCOUNT_MAP[exp.Category] || (isPetty ? '5204' : '5208');
    const expAcc = state.accounts.find(a=>a.Code===expAccCode) || {Name: isPetty ? 'بوفيه ونثريات وضيافة' : 'مصروفات تشغيلية أخرى وفروق الدرج'};
    const pLow = String(exp.PaymentMethod || 'نقدي').toLowerCase();
    const isBank = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('محفظ') || pLow.includes('فودافون');
    const creditCode = isBank ? '1102' : '1101';
    const creditName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
    recordAutoJournalEntry(
      `${isPetty?'نثريات':'مصروف'}: ${exp.Title} (${exp.Category})`,
      'Expense',
      exp.ID,
      [
        {AccountCode:expAccCode, AccountName:expAcc.Name, Debit:Number(exp.Amount), Credit:0, Notes:exp.Notes||exp.Title},
        {AccountCode:creditCode, AccountName:creditName, Debit:0, Credit:Number(exp.Amount), Notes: `سداد عبر ${exp.PaymentMethod || 'نقدي'}`}
      ]
    ).catch(e => {
      console.warn('[saveExpenseRemote] Expense auto journal failed:', e && e.message ? e.message : e);
      if (typeof showToast === 'function') showToast('تم تسجيل المصروف ولكن تعذر ترحيل قيد اليومية: ' + ((e && e.message) || e), 'warning', 4500);
    });
  }

  return apiPost('saveExpense', {data: exp, clientRef, user: exp.By});
}
async function deleteExpenseRemote(id){
  if(!state.user) throw new Error('يجب تسجيل الدخول لحذف المصروف');
  const exp = (state.expenses || []).find(x => String(x.ID) === String(id));
  const prevExpenses = [...(state.expenses || [])];
  state.expenses = state.expenses.filter(x => String(x.ID) !== String(id));
  setCache('expenses', state.expenses);

  try {
    const res = await apiPost('deleteExpense', {id, role: state.user.role});
    // Reverse corresponding GL journal entry if present (Odoo 20 immutability)
    if (exp && Number(exp.Amount || 0) > 0) {
      const amt = round2(Number(exp.Amount || 0));
      const pLow = String(exp.PaymentMethod || 'نقدي').toLowerCase();
      const isBank = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('محفظ') || pLow.includes('فودافون');
      const cashCode = isBank ? '1102' : '1101';
      const cashName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
      const isIncome = exp.Type === 'in' || exp.Type === 'income';
      const isDraw = !isIncome && (exp.Category === 'مسحوبات شخصية' || exp.Category === 'جاري الشركاء' || String(exp.Title||'').includes('مسحوبات'));
      const isSupplier = exp.Category === 'موردين' || exp.Category === 'الموردين' || exp.Category === 'سداد موردين ومشتريات' || String(exp.Category||'').includes('مورد') || exp.Type === 'supplier';
      const expAccCode = isIncome ? '4201' : (isDraw ? '3103' : (isSupplier ? '2101' : (EXPENSE_ACCOUNT_MAP[exp.Category] || exp.AccountCode || '5208')));
      const expAccName = (typeof getAccountName === 'function') ? getAccountName(expAccCode, exp.Category || 'مصروفات') : (exp.Category || 'مصروفات');
      const revLines = isIncome
        ? [
            { AccountCode: expAccCode, AccountName: expAccName, Debit: amt, Credit: 0, Notes: `عكس إيداع محذوف: ${exp.Title || ''}` },
            { AccountCode: cashCode, AccountName: cashName, Debit: 0, Credit: amt, Notes: `عكس إيداع محذوف #${exp.ID}` }
          ]
        : [
            { AccountCode: cashCode, AccountName: cashName, Debit: amt, Credit: 0, Notes: `عكس منصرف محذوف: ${exp.Title || ''}` },
            { AccountCode: expAccCode, AccountName: expAccName, Debit: 0, Credit: amt, Notes: `عكس منصرف محذوف #${exp.ID}` }
          ];
      await recordAutoJournalEntry(
        `عكس حركة خزينة محذوفة: ${exp.Title || exp.Category || exp.ID}`,
        'Expense_Void',
        exp.ID,
        revLines
      ).catch(e => { console.warn('[deleteExpenseRemote] Reversal journal error:', e.message); });
    }
    return res;
  } catch (err) {
    state.expenses = prevExpenses;
    setCache('expenses', state.expenses);
    throw err;
  }
}

async function loadServices(){
  const rows = await apiGet('getServices');
  setCache('services', rows);
  return rows;
}
async function loadPurchases(){
  const rows = await apiGet('getPurchases');
  setCache('purchases', rows);
  return rows;
}
async function savePurchaseRemote(p, itemsList = []){
  if(!p.ID) p.ID = 'pur_' + Date.now();
  const clientRef = _ensureClientRef(p);
  p.clientRef = clientRef;
  if(!p.Date) p.Date = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);
  p.By = state.user ? state.user.name : 'نظام';
  p.Total = Number(p.Total || 0);
  p.AmountPaid = p.AmountPaid != null ? Number(p.AmountPaid) : p.Total;
  const remaining = Math.max(0, p.Total - p.AmountPaid);

  const idx = state.purchases.findIndex(x => String(x.ID) === String(p.ID));
  if(idx > -1) state.purchases[idx] = p;
  else state.purchases.push(p);
  setCache('purchases', state.purchases);

  // Auto-increment local inventory & Moving Weighted Average Cost (WAC) [F4]
  if(Array.isArray(itemsList) && itemsList.length > 0){
    for(const it of itemsList){
      if(!it.itemId) continue;
      const invItem = (state.inventory || []).find(x => String(x.ID) === String(it.itemId));
      if(invItem){
        const oldQty = Number(invItem.Quantity || 0);
        const oldCost = Number(invItem.PurchasePrice || 0);
        const newQty = Number(it.qty || 0);
        const newCost = Number(it.purchasePrice || 0);
        const totalQty = oldQty + newQty;
        invItem.Quantity = totalQty;
        if(newCost > 0){
          invItem.PurchasePrice = oldQty <= 0
            ? newCost
            : (totalQty > 0 ? round4(((oldQty * oldCost) + (newQty * newCost)) / totalQty) : newCost);
        }
      }
    }
    setCache('inventory', state.inventory);
  }

  // F3: Auto Journal Entry for Purchase with Input VAT routing
  // Dr. 1104 (مخزون البضائع وقطع الغيار): netInventoryCost
  // Dr. 1105 (ضريبة القيمة المضافة القابلة للخصم - مدخلات): taxAmt (if taxAmt > 0)
  // Cr. 1101/1102 (الخزينة/البنك): AmountPaid
  // Cr. 2101 (الموردون والدائنون): Remaining
  const taxAmt = Math.max(0, Number(p.TaxAmount || 0));
  const netInventoryCost = Math.max(0, Math.round((p.Total - taxAmt) * 100) / 100);

  const journalLines = [
    { AccountCode: '1104', AccountName: 'مخزون البضائع وقطع الغيار', Debit: netInventoryCost, Credit: 0, Notes: `شراء وتوريد مخزون (${p.Supplier} - ${p.ItemsSummary})` }
  ];
  if(taxAmt > 0){
    journalLines.push({
      AccountCode: '1105',
      AccountName: 'ضريبة القيمة المضافة القابلة للخصم (مدخلات)',
      Debit: taxAmt,
      Credit: 0,
      Notes: `ضريبة مدخلات مشتريات فاتورة: ${p.ID}`
    });
  }
  if(p.AmountPaid > 0){
    const pLow = String(p.PaymentMethod || 'نقدي').toLowerCase();
    const isBank = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('محفظ') || pLow.includes('فودافون');
    journalLines.push({
      AccountCode: isBank ? '1102' : '1101',
      AccountName: isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)',
      Debit: 0,
      Credit: p.AmountPaid,
      Notes: `سداد مشتريات للمورد: ${p.Supplier}`
    });
  }
  if(remaining > 0){
    journalLines.push({
      AccountCode: '2101',
      AccountName: 'الموردون والدائنون',
      Debit: 0,
      Credit: remaining,
      Notes: `رصيد آجل لمورد (${p.Supplier}) فاتورة #${String(p.ID).slice(-6)}`
    });
  }

  const je = await recordAutoJournalEntry(
    `فاتورة شراء وتوريد مخزون (${p.Supplier} - ${p.ItemsSummary})`,
    'Purchase',
    p.ID,
    journalLines
  ).catch(e => console.warn('Purchase journal error:', e));

  recordAuditLog('فاتورة شراء', 'المخزن', `تسجيل فاتورة شراء من المورد (${p.Supplier}) بقيمة ${p.Total} ج.م - الأصناف: ${p.ItemsSummary}`, p.ID);

  return apiPost('savePurchase', {
    id: p.ID,
    clientRef,
    date: p.Date,
    supplier: p.Supplier,
    supplierId: p.SupplierID || '',
    itemsSummary: p.ItemsSummary,
    total: p.Total,
    taxAmount: taxAmt,
    amountPaid: p.AmountPaid,
    warrantyMonths: p.WarrantyMonths || '',
    items: itemsList,
    journalEntry: je,
    user: p.By
  });
}
async function loadSuppliers(){
  const rows = await apiGet('getSuppliers');
  setCache('suppliers', rows);
  return rows;
}
async function saveSupplierRemote(s){
  if(!s.ID) s.ID = 'sup_' + Date.now();
  if(!s.Title && s.title) s.Title = s.title;
  s.Title = s.Title || '';
  const idx = state.suppliers.findIndex(x => (s.ID && x.ID === s.ID) || (s.Name && x.Name === s.Name));
  if(idx > -1) state.suppliers[idx] = s;
  else state.suppliers.push(s);
  setCache('suppliers', state.suppliers);
  return apiPost('saveSupplier', {data:s});
}

async function loadExpenses(){
  const rows = await apiGet('getExpenses');
  setCache('expenses', rows);
  return rows;
}

/* ---------------- Invoices Management & Conversion Engine ---------------- */
async function loadInvoices(){
  const rows = await apiGet('getInvoices');
  const mapped = (Array.isArray(rows)?rows:[]).map(inv=>({
    ...inv,
    Items: (typeof tryParseJsonArray === 'function')
      ? tryParseJsonArray(inv.ItemsJSON, Array.isArray(inv.Items) ? inv.Items : [], `invoice:${inv.ID || inv.InvoiceNumber || ''}`)
      : (Array.isArray(inv.Items) ? inv.Items : [])
  }));
  state.invoices = mapped;
  setCache('invoices', mapped);
  return mapped;
}
async function saveInvoiceRemote(inv, extraOpts = null){
  if(!inv.ID) inv.ID = 'inv_' + Date.now();
  const clientRef = _ensureClientRef(inv);
  inv.clientRef = clientRef;
  const optsObj = (extraOpts && typeof extraOpts === 'object') ? extraOpts : {};
  const supervisorAuthToken = typeof extraOpts === 'string'
    ? extraOpts
    : (inv.supervisorAuthToken || optsObj.supervisorAuthToken || '');
  if ('supervisorAuthToken' in inv) delete inv.supervisorAuthToken;
  if(!inv.InvoiceNumber) inv.InvoiceNumber = (typeof nextInvoiceNumber === 'function') ? nextInvoiceNumber() : ('INV-' + new Date().getFullYear() + '-0001');
  if(!inv.Date) inv.Date = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0,10);
  if(!inv.DueDate) inv.DueDate = inv.Date;
  inv.By = state.user ? state.user.name : 'نظام';
  const idx = state.invoices.findIndex(x=>x.ID===inv.ID);
  const isExisting = idx > -1;
  if(idx>-1) state.invoices[idx] = inv; else state.invoices.push(inv);
  setCache('invoices', state.invoices);

  // Auto-ensure invoice customer is saved to directory
  if(inv.CustomerName && inv.CustomerName !== 'عميل زائر' && inv.CustomerName !== 'عميل' && inv.CustomerName !== 'زبون'){
    const cPhone = String(inv.CustomerPhone || '').trim();
    const cNameLow = String(inv.CustomerName).trim().toLowerCase();
    const existing = (state.customers || []).find(c => {
      if(cPhone && cPhone !== '0000000000' && c.phone === cPhone) return true;
      if((c.name||'').trim().toLowerCase() === cNameLow) return true;
      return false;
    });
    if(!existing){
      const newC = {
        title: inv.CustomerTitle || '',
        name: inv.CustomerName.trim(),
        phone: cPhone,
        email: '',
        taxNumber: inv.CustomerTaxNumber || '',
        address: inv.CustomerAddress || ''
      };
      state.customers.push(newC);
      setCache('customers', state.customers);
      try { saveCustomerRemote(newC); } catch(e){}
    } else {
      let changed = false;
      if(cPhone && cPhone !== '0000000000' && (!existing.phone || existing.phone === '0000000000')){
        existing.phone = cPhone;
        changed = true;
      }
      if(inv.CustomerTaxNumber && !existing.taxNumber){ existing.taxNumber = inv.CustomerTaxNumber; changed = true; }
      if(inv.CustomerAddress && !existing.address){ existing.address = inv.CustomerAddress; changed = true; }
      if(changed){
        setCache('customers', state.customers);
        try { saveCustomerRemote(existing); } catch(e){}
      }
    }
  }

  // F7: Auto Journal Entry for Invoice
  const totalAmt = Number(inv.Total != null ? inv.Total : (inv.NetTotal || 0));
  const paidAmt = Math.min(totalAmt, Math.max(0, Number(inv.AmountPaid || 0)));
  const unpaidDebt = Math.max(0, totalAmt - paidAmt);
  let journalEntry = null;

  if (totalAmt > 0 && !inv.skipAutoJournal && !isExisting) {
    const pLow = String(inv.PaymentMethod || 'نقدي').toLowerCase();
    const isBank = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('محفظ') || pLow.includes('فودافون');
    const debitAccCode = isBank ? '1102' : '1101';
    const debitAccName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
    const invNum = inv.InvoiceNumber || inv.ID;
    const custName = inv.CustomerName || 'عميل';

    const lines = [];
    if (paidAmt > 0) {
      lines.push({
        AccountCode: debitAccCode,
        AccountName: debitAccName,
        Debit: paidAmt,
        Credit: 0,
        Notes: `تحصيل فاتورة مبيعات #${invNum}`
      });
    }
    if (unpaidDebt > 0) {
      lines.push({
        AccountCode: '1103',
        AccountName: 'العملاء والمدينون',
        Debit: unpaidDebt,
        Credit: 0,
        Notes: `آجل فاتورة مبيعات #${invNum} (${custName})`
      });
    }
    const taxAmt = Math.max(0, Number(inv.TaxAmount || 0));
    const netRevenue = Math.max(0, Math.round((totalAmt - taxAmt) * 100) / 100);

    const isCctvOrProject = inv.AccountCode === '4103' || 
                            inv.ReferenceType === 'مشروع كاميرات' || 
                            inv.ReferenceType === 'عرض سعر' || 
                            inv.ReferenceType === 'عقد صيانة' ||
                            inv.ReferenceType === 'مرحلة مشروع' ||
                            inv.ReferenceType === 'ProjectMilestone';
    const revCode = isCctvOrProject ? '4103' : (inv.AccountCode || '4102');
    const revName = (typeof getAccountName === 'function') 
      ? getAccountName(revCode, isCctvOrProject ? 'إيرادات تركيب كاميرات وأنظمة' : 'إيرادات مبيعات بضائع وقطع غيار')
      : (isCctvOrProject ? 'إيرادات تركيب كاميرات وأنظمة' : 'إيرادات مبيعات بضائع وقطع غيار');

    lines.push({
      AccountCode: revCode,
      AccountName: revName,
      Debit: 0,
      Credit: netRevenue,
      Notes: `صافي إيراد فاتورة ${isCctvOrProject ? 'مشاريع وأنظمة' : 'مبيعات'} #${invNum} (${custName})`
    });
    if (taxAmt > 0) {
      lines.push({
        AccountCode: '2104',
        AccountName: 'ضريبة القيمة المضافة المستحقة (مخرجات)',
        Debit: 0,
        Credit: taxAmt,
        Notes: `ضريبة مخرجات فاتورة مبيعات #${invNum}`
      });
    }

    journalEntry = await recordAutoJournalEntry(
      `فاتورة مبيعات #${invNum} - العميل: ${custName}`,
      'Invoice',
      inv.ID,
      lines
    ).catch(e => console.warn('Invoice journal posting error:', e));
  }

  const invoicePayload = { data: inv, clientRef, journalEntry, user: inv.By, autoRenumber: true };
  if (supervisorAuthToken) {
    invoicePayload.supervisorAuthToken = supervisorAuthToken;
  }
  const res = await apiPost('saveInvoice', invoicePayload);

  if(res && res.renumbered && res.newInvoiceNumber){
    inv.InvoiceNumber = res.newInvoiceNumber;
    const invIdx = state.invoices.findIndex(x => x.ID === inv.ID);
    if(invIdx > -1) state.invoices[invIdx].InvoiceNumber = res.newInvoiceNumber;
    setCache('invoices', state.invoices);
    if(typeof showToast === 'function'){
      showToast(`تنبيه: تم تحديث رقم الفاتورة تلقائياً إلى #${res.newInvoiceNumber} لمنع التكرار`, 'warning');
    }
  }

  return res;
}

async function deleteInvoiceRemote(id){
  if(!state.user) throw new Error('يجب تسجيل الدخول لإلغاء الفاتورة');
  const inv = (state.invoices || []).find(x => String(x.ID) === String(id) || String(x.InvoiceNumber) === String(id));
  const prevInvoices = [...(state.invoices || [])];
  state.invoices = state.invoices.filter(x=>x.ID!==id);
  setCache('invoices', state.invoices);

  try {
    const res = await apiPost('deleteInvoice', {id, role: state.user.role});
    // F7: Reverse invoice journal mirroring original revenue account (4103 vs 4102) AND VAT (2104)
    if (inv) {
      const totalAmt = round2(Number(inv.Total != null ? inv.Total : (inv.NetTotal || 0)));
      const paidAmt = Math.min(totalAmt, Math.max(0, round2(Number(inv.AmountPaid || 0))));
      const unpaidDebt = Math.max(0, round2(totalAmt - paidAmt));
      const taxAmt = Math.max(0, round2(Number(inv.TaxAmount || 0)));
      const netRev = Math.max(0, round2(totalAmt - taxAmt));
      if (totalAmt > 0) {
        const pLow = String(inv.PaymentMethod || 'نقدي').toLowerCase();
        const isBank = pLow.includes('فيزا') || pLow.includes('card') || pLow.includes('انستاباي') || pLow.includes('إنستاباي') || pLow.includes('محفظ') || pLow.includes('فودافون');
        const cashCode = isBank ? '1102' : '1101';
        const cashName = isBank ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الخزينة الرئيسية (النقدية)';
        const invNum = inv.InvoiceNumber || inv.ID;
        const isCctvOrProject = inv.AccountCode === '4103' ||
                                inv.ReferenceType === 'مشروع كاميرات' ||
                                inv.ReferenceType === 'عرض سعر' ||
                                inv.ReferenceType === 'عقد صيانة' ||
                                inv.ReferenceType === 'مرحلة مشروع' ||
                                inv.ReferenceType === 'ProjectMilestone';
        const revCode = isCctvOrProject ? '4103' : (inv.AccountCode || '4102');
        const revName = (typeof getAccountName === 'function')
          ? getAccountName(revCode, isCctvOrProject ? 'إيرادات تركيب كاميرات وأنظمة' : 'إيرادات مبيعات بضائع وقطع غيار')
          : (isCctvOrProject ? 'إيرادات تركيب كاميرات وأنظمة' : 'إيرادات مبيعات بضائع وقطع غيار');

        const lines = [
          {
            AccountCode: revCode,
            AccountName: revName,
            Debit: netRev,
            Credit: 0,
            Notes: `عكس صافي إيراد فاتورة ملغاة #${invNum}`
          }
        ];
        if (taxAmt > 0) {
          lines.push({
            AccountCode: '2104',
            AccountName: 'ضريبة القيمة المضافة المستحقة (مخرجات)',
            Debit: taxAmt,
            Credit: 0,
            Notes: `عكس ضريبة مخرجات فاتورة ملغاة #${invNum}`
          });
        }
        if (paidAmt > 0) {
          lines.push({
            AccountCode: cashCode,
            AccountName: cashName,
            Debit: 0,
            Credit: paidAmt,
            Notes: `عكس تحصيل فاتورة ملغاة #${invNum}`
          });
        }
        if (unpaidDebt > 0) {
          lines.push({
            AccountCode: '1103',
            AccountName: 'العملاء والمدينون',
            Debit: 0,
            Credit: unpaidDebt,
            Notes: `عكس مديونية آجل فاتورة ملغاة #${invNum}`
          });
        }
        await recordAutoJournalEntry(
          `إلغاء فاتورة مبيعات #${invNum}`,
          'Invoice_Void',
          inv.ID,
          lines
        ).catch(e => { console.warn('[deleteInvoiceRemote] Reversal journal error:', e.message); });
      }
    }
    return res;
  } catch (err) {
    state.invoices = prevInvoices;
    setCache('invoices', state.invoices);
    throw err;
  }
}

/* ============================================================
   Serials, Warranty, Stocktake, BOM & Purchase Returns Engine (U12)
   ============================================================ */

/* ---------------- Serials & Warranty Lifecycle ---------------- */
async function loadSerials(){
  const rows = await apiGet('getSerials');
  state.serials = Array.isArray(rows) ? rows : [];
  setCache('serials', state.serials);
  return state.serials;
}

async function saveSerialRemote(serialObj){
  if(!serialObj.ID) serialObj.ID = 'sn_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  serialObj.Serial = String(serialObj.Serial || '').trim();
  serialObj.Status = serialObj.Status || 'In Stock';
  if(!serialObj.WarrantyEnd && serialObj.WarrantyMonths && serialObj.SoldDate) {
    const d = new Date(serialObj.SoldDate);
    d.setMonth(d.getMonth() + Number(serialObj.WarrantyMonths || 0));
    serialObj.WarrantyEnd = d.toISOString().slice(0, 10);
  }

  const idx = (state.serials || []).findIndex(x => String(x.ID) === String(serialObj.ID));
  if(idx > -1) state.serials[idx] = serialObj;
  else (state.serials = state.serials || []).push(serialObj);
  setCache('serials', state.serials);

  recordAuditLog('رقم تسلسلي', 'المخزن', `حفظ رقم تسلسلي (${serialObj.Serial}) للصنف (${serialObj.ItemName || serialObj.ItemID})`, serialObj.ID);

  return apiPost('saveSerial', {
    id: serialObj.ID,
    itemId: serialObj.ItemID,
    itemName: serialObj.ItemName,
    serial: serialObj.Serial,
    purchaseId: serialObj.PurchaseID || '',
    supplierId: serialObj.SupplierID || '',
    warrantyMonths: serialObj.WarrantyMonths || '',
    warrantyEnd: serialObj.WarrantyEnd || '',
    status: serialObj.Status,
    soldRef: serialObj.SoldRef || '',
    soldDate: serialObj.SoldDate || '',
    projectId: serialObj.ProjectID || '',
    notes: serialObj.Notes || ''
  });
}

async function markSerialSoldRemote(serialIdOrSerial, soldRef = '', soldDate = '', warrantyEnd = ''){
  const target = String(serialIdOrSerial || '').trim();
  const serialRow = (state.serials || []).find(x => String(x.ID) === target || String(x.Serial) === target);
  const nowStr = soldDate || ((typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10));

  if(serialRow){
    if(serialRow.Status === 'Sold' && serialRow.SoldRef && serialRow.SoldRef !== soldRef){
      throw new Error(`الرقم التسلسلي (${serialRow.Serial}) مباع بالفعل للعملية (${serialRow.SoldRef})`);
    }
    serialRow.Status = 'Sold';
    serialRow.SoldRef = soldRef;
    serialRow.SoldDate = nowStr;
    if(warrantyEnd) {
      serialRow.WarrantyEnd = warrantyEnd;
    } else if(serialRow.WarrantyMonths) {
      const d = new Date(nowStr);
      d.setMonth(d.getMonth() + Number(serialRow.WarrantyMonths));
      serialRow.WarrantyEnd = d.toISOString().slice(0, 10);
    }
    setCache('serials', state.serials);
    recordAuditLog('تخصيص سيريال مبيع', 'المخزن', `بيع وتخصيص الرقم التسلسلي (${serialRow.Serial}) للعملية (${soldRef})`, serialRow.ID);
  }

  return apiPost('markSerialSold', {
    serialId: serialRow ? serialRow.ID : target,
    serial: target,
    soldRef,
    soldDate: nowStr,
    warrantyEnd: serialRow ? (serialRow.WarrantyEnd || '') : warrantyEnd
  });
}

function getSerialsForItem(itemId){
  return (state.serials || []).filter(s => String(s.ItemID) === String(itemId));
}

function getAvailableSerialsForItem(itemId){
  return (state.serials || []).filter(s => String(s.ItemID) === String(itemId) && (s.Status === 'In Stock' || !s.Status));
}

function findSerialInfo(serialNumber){
  if(!serialNumber) return null;
  const sClean = String(serialNumber).trim().toLowerCase();
  return (state.serials || []).find(s => String(s.Serial || '').trim().toLowerCase() === sClean) || null;
}

function isSerialUnderWarranty(serialObj){
  if(!serialObj) return false;
  if(serialObj.WarrantyEnd) {
    const end = new Date(serialObj.WarrantyEnd);
    return end >= new Date(new Date().toISOString().slice(0, 10));
  }
  if(serialObj.SoldDate && serialObj.WarrantyMonths) {
    const end = new Date(serialObj.SoldDate);
    end.setMonth(end.getMonth() + Number(serialObj.WarrantyMonths));
    return end >= new Date(new Date().toISOString().slice(0, 10));
  }
  return false;
}

/* ---------------- BOM & Bundle Kits Engine ---------------- */
async function loadBundleItems(){
  const rows = await apiGet('getBundleItems');
  state.bundleItems = Array.isArray(rows) ? rows : [];
  setCache('bundle_items', state.bundleItems);
  return state.bundleItems;
}

async function saveBundleItemRemote(bundleItemObj){
  if(!bundleItemObj.ID) bundleItemObj.ID = 'bnd_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  bundleItemObj.Quantity = Number(bundleItemObj.Quantity || 1);

  const idx = (state.bundleItems || []).findIndex(x => String(x.ID) === String(bundleItemObj.ID));
  if(idx > -1) state.bundleItems[idx] = bundleItemObj;
  else (state.bundleItems = state.bundleItems || []).push(bundleItemObj);
  setCache('bundle_items', state.bundleItems);

  recordAuditLog('تجميعة صنف BOM', 'المخزن', `ربط مكون (${bundleItemObj.ComponentName || bundleItemObj.ComponentItemID}) بالطقم #${bundleItemObj.BundleItemID}`, bundleItemObj.ID);

  return apiPost('saveBundleItem', {
    id: bundleItemObj.ID,
    bundleItemId: bundleItemObj.BundleItemID,
    componentItemId: bundleItemObj.ComponentItemID,
    componentName: bundleItemObj.ComponentName || '',
    quantity: bundleItemObj.Quantity,
    notes: bundleItemObj.Notes || ''
  });
}

async function deleteBundleItemRemote(bundleItemId){
  state.bundleItems = (state.bundleItems || []).filter(x => String(x.ID) !== String(bundleItemId));
  setCache('bundle_items', state.bundleItems);
  recordAuditLog('حذف مكون BOM', 'المخزن', `حذف مكون تجميعة #${bundleItemId}`, bundleItemId);
  return apiPost('deleteBundleItem', { id: bundleItemId });
}

function getBundleComponents(bundleItemId){
  return (state.bundleItems || []).filter(b => String(b.BundleItemID) === String(bundleItemId));
}

function calculateBundleCost(bundleItemId){
  const components = getBundleComponents(bundleItemId);
  if(!components.length) {
    const inv = (state.inventory || []).find(x => String(x.ID) === String(bundleItemId));
    return Number(inv ? (inv.PurchasePrice || 0) : 0);
  }
  let totalCost = 0;
  components.forEach(comp => {
    const inv = (state.inventory || []).find(x => String(x.ID) === String(comp.ComponentItemID));
    const unitCost = Number(inv ? (inv.PurchasePrice || 0) : 0);
    totalCost += unitCost * Number(comp.Quantity || 1);
  });
  return round2(totalCost);
}

function deductBundleComponentsStock(bundleItemId, multiplier = 1){
  const components = getBundleComponents(bundleItemId);
  if(!components.length) return false;
  components.forEach(comp => {
    const inv = (state.inventory || []).find(x => String(x.ID) === String(comp.ComponentItemID));
    if(inv){
      const deductQty = Number(comp.Quantity || 1) * Number(multiplier || 1);
      inv.Quantity = Math.max(0, Number(inv.Quantity || 0) - deductQty);
    }
  });
  setCache('inventory', state.inventory);
  return true;
}

/* ---------------- Stocktake Sessions & Adjustments Engine ---------------- */
async function loadStocktakeSessions(){
  const rows = await apiGet('getStocktakeSessions');
  state.stocktakeSessions = Array.isArray(rows) ? rows : [];
  setCache('stocktake_sessions', state.stocktakeSessions);
  return state.stocktakeSessions;
}

async function commitStocktakeSessionRemote(sessionData){
  if(!sessionData.id) sessionData.id = 'stk_' + Date.now();
  if(!sessionData.sessionNumber) sessionData.sessionNumber = 'STK-' + new Date().getFullYear() + '-' + Math.floor(Math.random() * 10000);
  if(!sessionData.date) sessionData.date = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);
  sessionData.title = sessionData.title || 'جلسة جرد مخزني دوري';
  sessionData.status = 'Committed';
  sessionData.createdBy = sessionData.createdBy || (state.user ? state.user.name : 'مسؤول');
  sessionData.committedBy = state.user ? state.user.name : 'مسؤول';

  const lines = Array.isArray(sessionData.lines) ? sessionData.lines : [];
  let totalDeficitCost = 0;
  let totalSurplusCost = 0;
  let netDifferenceQty = 0;

  // Apply physical counts to local inventory state immediately
  lines.forEach(l => {
    const exp = Number(l.expectedQty || 0);
    const cnt = Number(l.countedQty || 0);
    const diff = cnt - exp;
    const unitCost = Number(l.unitCost || 0);
    const diffCost = round2(diff * unitCost);

    l.differenceQty = diff;
    l.totalDifferenceCost = diffCost;
    netDifferenceQty += diff;

    if(diffCost < 0) totalDeficitCost += Math.abs(diffCost);
    else if(diffCost > 0) totalSurplusCost += diffCost;

    const inv = (state.inventory || []).find(x => String(x.ID) === String(l.itemId));
    if(inv){
      inv.Quantity = cnt;
    }
  });
  setCache('inventory', state.inventory);

  sessionData.totalDiscrepancyCost = round2(totalSurplusCost - totalDeficitCost);
  sessionData.netDifferenceQty = netDifferenceQty;

  // Save session & lines to local cache
  const sessIdx = (state.stocktakeSessions || []).findIndex(x => String(x.ID) === String(sessionData.id));
  if(sessIdx > -1) state.stocktakeSessions[sessIdx] = sessionData;
  else (state.stocktakeSessions = state.stocktakeSessions || []).unshift(sessionData);
  setCache('stocktake_sessions', state.stocktakeSessions);

  if(!state.stocktakeLines) state.stocktakeLines = [];
  lines.forEach(l => {
    l.SessionID = sessionData.id;
    state.stocktakeLines.push(l);
  });
  setCache('stocktake_lines', state.stocktakeLines);

  // Financial Double-Entry Auto Journal Entry:
  // Shortage/Deficit (عجز الجرد): Dr 5209 (عجز وفروق الجرد المخزني), Cr 1104 (مخزون البضائع ومستلزمات الصيانة)
  // Surplus (زيادة الجرد): Dr 1104 (مخزون البضائع ومستلزمات الصيانة), Cr 4201 (إيرادات وأرباح متنوعة وزيادة الجرد)
  const journalLines = [];
  if(totalDeficitCost > 0){
    journalLines.push({
      AccountCode: '5209',
      AccountName: 'عجز وفروق الجرد المخزني',
      Debit: round2(totalDeficitCost),
      Credit: 0,
      Notes: `إثبات عجز وفروق الجرد الدفتري لجلسة #${sessionData.sessionNumber}`
    });
    journalLines.push({
      AccountCode: '1104',
      AccountName: 'مخزون البضائع وقطع الغيار',
      Debit: 0,
      Credit: round2(totalDeficitCost),
      Notes: `تخفيض قيمة المخزون لمطابقة الجرد الفعلي جلسة #${sessionData.sessionNumber}`
    });
  }
  if(totalSurplusCost > 0){
    journalLines.push({
      AccountCode: '1104',
      AccountName: 'مخزون البضائع وقطع الغيار',
      Debit: round2(totalSurplusCost),
      Credit: 0,
      Notes: `زيادة قيمة المخزون بموجب فائض الجرد الفعلي جلسة #${sessionData.sessionNumber}`
    });
    journalLines.push({
      AccountCode: '4201',
      AccountName: 'إيرادات وأرباح متنوعة وزيادة الجرد',
      Debit: 0,
      Credit: round2(totalSurplusCost),
      Notes: `إثبات فائض وزيادة الجرد المخزني جلسة #${sessionData.sessionNumber}`
    });
  }

  let je = null;
  if(journalLines.length > 0){
    je = await recordAutoJournalEntry(
      `تسوية فروق جرد مخزني #${sessionData.sessionNumber}`,
      'Stocktake_Adjustment',
      sessionData.id,
      journalLines
    ).catch(e => console.warn('Stocktake journal error:', e));
  }

  recordAuditLog('اعتماد جرد مخزني', 'المخزن', `اعتماد وترحيل جلسة جرد مخزني #${sessionData.sessionNumber} - فروق القيمة: ${sessionData.totalDiscrepancyCost} ج.م`, sessionData.id);

  return apiPost('commitStocktakeSession', {
    id: sessionData.id,
    sessionNumber: sessionData.sessionNumber,
    date: sessionData.date,
    title: sessionData.title,
    status: sessionData.status,
    totalDiscrepancyCost: sessionData.totalDiscrepancyCost,
    netDifferenceQty: sessionData.netDifferenceQty,
    createdBy: sessionData.createdBy,
    committedBy: sessionData.committedBy,
    notes: sessionData.notes || '',
    lines,
    journalEntry: je,
    user: state.user ? state.user.name : 'مسؤول'
  });
}

/* ---------------- Purchase Returns Engine ---------------- */
async function loadPurchaseReturns(){
  const rows = await apiGet('getPurchaseReturns');
  state.purchaseReturns = Array.isArray(rows) ? rows : [];
  setCache('purchase_returns', state.purchaseReturns);
  return state.purchaseReturns;
}

async function savePurchaseReturnRemote(pret, itemsList = []){
  if(!pret.ID) pret.ID = 'pret_' + Date.now();
  const clientRef = _ensureClientRef(pret);
  pret.clientRef = clientRef;
  if(!pret.ReturnNumber) pret.ReturnNumber = 'PR-' + new Date().getFullYear() + '-' + Math.floor(Math.random() * 10000);
  if(!pret.Date) pret.Date = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);
  pret.By = state.user ? state.user.name : 'نظام';
  pret.Total = Number(pret.Total || 0);
  pret.TaxAmount = Number(pret.TaxAmount || 0);
  pret.RefundMethod = pret.RefundMethod || 'نقدي';

  const idx = (state.purchaseReturns || []).findIndex(x => String(x.ID) === String(pret.ID));
  if(idx > -1) state.purchaseReturns[idx] = pret;
  else (state.purchaseReturns = state.purchaseReturns || []).unshift(pret);
  setCache('purchase_returns', state.purchaseReturns);

  // Decrement local inventory stock
  if(Array.isArray(itemsList) && itemsList.length > 0){
    itemsList.forEach(it => {
      if(!it.itemId) return;
      const inv = (state.inventory || []).find(x => String(x.ID) === String(it.itemId));
      if(inv){
        const deductQty = Number(it.qty || 0);
        inv.Quantity = Math.max(0, Number(inv.Quantity || 0) - deductQty);
      }
    });
    setCache('inventory', state.inventory);
  }

  // Deduct supplier debt if refund is on credit/balance (allow negative supplier payable = credit balance)
  if(pret.SupplierID && (pret.RefundMethod === 'آجل' || pret.RefundMethod === 'خصم من الرصيد' || pret.RefundMethod === 'رصيد مورد')){
    const sup = (state.suppliers || []).find(x => String(x.ID) === String(pret.SupplierID) || String(x.Name) === String(pret.SupplierName));
    if(sup){
      sup.Debt = round2(Number(sup.Debt || 0) - pret.Total);
      setCache('suppliers', state.suppliers);
    }
  }

  // Double-Entry Auto Journal with unified payment method classification
  const rMethLow = String(pret.RefundMethod || '').toLowerCase();
  const isRetBank = rMethLow.includes('بنك') || rMethLow.includes('شبك') || rMethLow.includes('فيزا') || rMethLow.includes('card') || rMethLow.includes('انستاباي') || rMethLow.includes('إنستاباي') || rMethLow.includes('instapay') || rMethLow.includes('محفظ') || rMethLow.includes('فودافون');
  const isRetCash = rMethLow.includes('نقد') || rMethLow.includes('كاش') || rMethLow.includes('cash');
  const debitAccount = isRetBank ? '1102' : (isRetCash ? '1101' : '2101');
  const debitName = (debitAccount === '1101') ? 'الخزينة الرئيسية (النقدية)' :
                    (debitAccount === '1102') ? 'البنك والحسابات الإلكترونية والمحافظ' : 'الموردون والدائنون';

  const retTaxAmt = Math.max(0, Number(pret.TaxAmount || 0));
  const netInventoryReversal = Math.max(0, round2(Number(pret.Total || 0) - retTaxAmt));

  const journalLines = [
    { AccountCode: debitAccount, AccountName: debitName, Debit: Number(pret.Total || 0), Credit: 0, Notes: `استرداد قيمة مرتجع مشتريات #${pret.ReturnNumber} من المورد ${pret.SupplierName}` },
    { AccountCode: '1104', AccountName: 'مخزون البضائع وقطع الغيار', Debit: 0, Credit: netInventoryReversal, Notes: `إخراج بضاعة مرتجعة لمورد فاتورة #${pret.ReturnNumber}` },
    ...(retTaxAmt > 0 ? [{ AccountCode: '1105', AccountName: 'ضريبة القيمة المضافة القابلة للخصم (مدخلات)', Debit: 0, Credit: retTaxAmt, Notes: `عكس ضريبة مدخلات لمرتجع مشتريات #${pret.ReturnNumber}` }] : [])
  ];

  const je = await recordAutoJournalEntry(
    `مرتجع مشتريات للمورد ${pret.SupplierName} #${pret.ReturnNumber}`,
    'Purchase_Return',
    pret.ID,
    journalLines
  ).catch(e => console.warn('Purchase return journal error:', e));

  recordAuditLog('مرتجع مشتريات', 'المخزن', `تسجيل مرتجع مشتريات للمورد (${pret.SupplierName}) بقيمة ${pret.Total} ج.م طريقة رد: ${pret.RefundMethod}`, pret.ID);

  return apiPost('savePurchaseReturn', {
    id: pret.ID,
    clientRef,
    returnNumber: pret.ReturnNumber,
    purchaseId: pret.PurchaseID || '',
    supplierId: pret.SupplierID || '',
    supplierName: pret.SupplierName || '',
    date: pret.Date,
    itemsSummary: pret.ItemsSummary || '',
    itemsJSON: JSON.stringify(itemsList),
    total: pret.Total,
    taxAmount: pret.TaxAmount,
    refundMethod: pret.RefundMethod,
    items: itemsList,
    journalEntry: je,
    notes: pret.Notes || '',
    user: pret.By
  });
}
