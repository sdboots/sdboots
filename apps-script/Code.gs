/**
 * SD Boots: stock sheet → website automation (Google Apps Script)
 *
 * What it does
 *  • Adds an "SD Boots" menu to the sheet.
 *  • New row? It gives the pair an ID (SD001…), today's date, and its own photo folder in Google Drive.
 *  • Drop photos into that folder and the photo links are filled in for you.
 *  • Any change → the website rebuilds itself within about 5 minutes (or click "Update website now").
 *  • When someone pays on the website, Stripe tells the site, the site tells this script,
 *    and the pair is marked SOLD, logged in "Orders", and you get an email.
 */

const STOCK = 'Stock';
const ORDERS = 'Orders';
const HEADERS = ['ID', 'Status', 'Brand', 'Model', 'Surface', 'Size (US)', 'Condition (/10)', 'New/Used', 'Price (NZD)', 'Description', 'Photos', 'Date Added', 'Sold Date'];
const ORDER_HEADERS = ['Date', 'ID', 'Boot', 'Amount (NZD)', 'Delivery', 'Name', 'Email', 'Phone', 'Address', 'Stripe session', 'Instagram'];
const NOTIFY_EMAIL = 'sd.bootsnz@gmail.com';
const TRADES = 'Trade-ins';
const TRADE_HEADERS = ['Date', 'Ref', 'Request', 'Wanted pair', 'Name', 'Location', 'Instagram', 'Phone', 'Email', 'Boot', 'Surface', 'Size (US)', 'Condition', 'Notes', 'Photos', 'Status'];
const props = () => PropertiesService.getScriptProperties();

/* ───────────────────────── Menu ───────────────────────── */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('SD Boots')
    .addItem('🔄 Update website now', 'updateWebsiteNow')
    .addItem('📷 Open photo folder for selected pair', 'openPhotoFolder')
    .addItem('🛠 Repair dropdowns', 'repairDropdowns')
    .addSeparator()
    .addItem('⚙️ First-time setup', 'setup')
    .addItem('🔗 Set Cloudflare deploy hook', 'setDeployHook')
    .addItem('🔑 Show website connection details', 'showConnection')
    .addToUi();
}

/* ───────────────────────── Setup ───────────────────────── */
function setup() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(STOCK) || ss.insertSheet(STOCK, 0);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#0c0c0c').setFontColor('#d4ff3a');
  sh.setFrozenRows(1);
  applyRules_(sh);

  const o = ss.getSheetByName(ORDERS) || ss.insertSheet(ORDERS);
  o.getRange(1, 1, 1, ORDER_HEADERS.length).setValues([ORDER_HEADERS]).setFontWeight('bold');
  o.setFrozenRows(1);

  photosRoot_();
  if (!props().getProperty('API_SECRET')) props().setProperty('API_SECRET', Utilities.getUuid().replace(/-/g, ''));

  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onEditInstalled').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('autoPublish').timeBased().everyMinutes(5).create();

  SpreadsheetApp.getUi().alert('SD Boots is set up ✅\n\nNext: SD Boots → "Set Cloudflare deploy hook".');
}

/** Clears every dropdown/format rule on the Stock tab and puts the right ones back on the right columns. */
function applyRules_(sh) {
  const n = sh.getMaxRows() - 1;
  sh.getRange(2, 1, n, sh.getMaxColumns()).clearDataValidations();
  const rule = (list) => SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build();
  sh.getRange(2, col('Status'), n).setDataValidation(rule(['Available', 'Sold', 'Hidden']));
  sh.getRange(2, col('Surface'), n).setDataValidation(rule(['FG', 'SG', 'AG', 'FG/AG', 'SG/FG']));
  sh.getRange(2, col('New/Used'), n).setDataValidation(rule(['Used', 'New']));
  sh.getRange(2, col('Size (US)'), n, 2).setNumberFormat('0.##');
  sh.getRange(2, col('Price (NZD)'), n).setNumberFormat('$#,##0.##');
  sh.getRange(2, col('Date Added'), n, 2).setNumberFormat('yyyy-mm-dd');
  const cf = (status, color) => SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(`=$B2="${status}"`).setBackground(color).setRanges([sh.getRange(2, 1, n, HEADERS.length)]).build();
  sh.setConditionalFormatRules([cf('Sold', '#f4d6d6'), cf('Hidden', '#eeeeee')]);
}

function repairDropdowns() {
  const sh = SpreadsheetApp.getActive().getSheetByName(STOCK);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#0c0c0c').setFontColor('#d4ff3a');
  applyRules_(sh);
  SpreadsheetApp.getActive().toast('Dropdowns and formats are fixed on every column.', 'SD Boots', 5);
}

function setDeployHook() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Cloudflare deploy hook', 'Paste the Deploy Hook URL from Cloudflare Pages → Settings → Builds → Deploy hooks:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() === ui.Button.OK && /^https:\/\//.test(r.getResponseText().trim())) {
    props().setProperty('DEPLOY_HOOK_URL', r.getResponseText().trim());
    ui.alert('Saved ✅');
  }
}

function showConnection() {
  SpreadsheetApp.getUi().alert(
    'Put these in Cloudflare Pages → Settings → Variables:\n\n' +
    'SHEET_API_URL = (this script\'s Web app URL from Deploy → Manage deployments)\n' +
    'SHEET_API_SECRET = ' + props().getProperty('API_SECRET'));
}

/* ───────────────────── Editing the sheet ───────────────────── */
function onEditInstalled(e) {
  const sh = e.range.getSheet();
  if (sh.getName() !== STOCK || e.range.getRow() < 2) return;
  const lock = LockService.getDocumentLock();
  lock.tryLock(10000);
  try {
    for (let r = e.range.getRow(); r <= e.range.getLastRow(); r++) fillRow_(sh, r);
  } finally { lock.releaseLock(); }
  props().setProperty('DIRTY', String(Date.now()));
}

function fillRow_(sh, r) {
  const row = sh.getRange(r, 1, 1, HEADERS.length).getValues()[0];
  const model = row[col('Model') - 1];
  if (!model) return;
  if (!row[0]) sh.getRange(r, 1).setValue(nextId_(sh));
  if (!row[col('Status') - 1]) sh.getRange(r, col('Status')).setValue('Available');
  if (!row[col('New/Used') - 1]) sh.getRange(r, col('New/Used')).setValue('Used');
  if (!row[col('Date Added') - 1]) sh.getRange(r, col('Date Added')).setValue(new Date());
  const status = sh.getRange(r, col('Status')).getValue();
  const sold = sh.getRange(r, col('Sold Date'));
  if (status === 'Sold' && !sold.getValue()) sold.setValue(new Date());
  photoFolder_(String(sh.getRange(r, 1).getValue()));
}

function nextId_(sh) {
  const ids = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1)).getValues().flat()
    .map((v) => parseInt(String(v).replace(/\D/g, ''), 10)).filter((n) => !isNaN(n));
  return 'SD' + String((ids.length ? Math.max.apply(null, ids) : 0) + 1).padStart(3, '0');
}

/* ───────────────────── Photos in Google Drive ───────────────────── */
function photosRoot_() {
  let id = props().getProperty('PHOTOS_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder('SD Boots Photos');
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  props().setProperty('PHOTOS_FOLDER_ID', f.getId());
  return f;
}

function photoFolder_(id) {
  if (!id) return null;
  const root = photosRoot_();
  const it = root.getFoldersByName(id);
  return it.hasNext() ? it.next() : root.createFolder(id);
}

function openPhotoFolder() {
  const sh = SpreadsheetApp.getActiveSheet();
  const r = sh.getActiveRange().getRow();
  if (sh.getName() !== STOCK || r < 2) return SpreadsheetApp.getUi().alert('Click a pair in the Stock tab first.');
  fillRow_(sh, r);
  const f = photoFolder_(String(sh.getRange(r, 1).getValue()));
  const html = HtmlService.createHtmlOutput(
    `<p style="font-family:sans-serif">Upload photos for <b>${sh.getRange(r, 1).getValue()}</b> here (from your phone, use the Google Drive app → this folder):</p>
     <p><a target="_blank" href="${f.getUrl()}" style="font-family:sans-serif;font-size:16px">Open photo folder ↗</a></p>
     <p style="font-family:sans-serif;color:#666">Photos are shown in name order. The first one is the cover photo.</p>`).setWidth(380).setHeight(170);
  SpreadsheetApp.getUi().showModalDialog(html, 'Photos');
}

/** Fills the Photos column from each pair's Drive folder. Returns true if anything changed. */
function syncPhotos_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(STOCK);
  const last = sh.getLastRow();
  if (last < 2) return false;
  const root = photosRoot_();
  const folders = {};
  const it = root.getFolders();
  while (it.hasNext()) { const f = it.next(); folders[f.getName()] = f; }
  const ids = sh.getRange(2, 1, last - 1).getValues().flat();
  const pc = col('Photos');
  const current = sh.getRange(2, pc, last - 1).getValues().flat();
  let changed = false;
  ids.forEach((id, i) => {
    const f = folders[String(id)];
    if (!f) return;
    const files = [];
    const fi = f.getFiles();
    while (fi.hasNext()) { const file = fi.next(); if (/^image\//.test(file.getMimeType())) files.push(file); }
    if (!files.length) return; // keep any links typed in by hand
    files.sort((a, b) => a.getName().localeCompare(b.getName(), undefined, { numeric: true }));
    const links = files.map((x) => 'https://drive.google.com/file/d/' + x.getId() + '/view').join('\n');
    if (links !== current[i]) { sh.getRange(i + 2, pc).setValue(links); changed = true; }
  });
  return changed;
}

/* ───────────────────── Publishing ───────────────────── */
function autoPublish() {
  if (syncPhotos_()) props().setProperty('DIRTY', String(Date.now()));
  const dirty = Number(props().getProperty('DIRTY') || 0);
  if (dirty && Date.now() - dirty > 60 * 1000) deploy_(); // wait for edits to settle
}

function updateWebsiteNow() {
  syncPhotos_();
  const ok = deploy_();
  SpreadsheetApp.getActive().toast(ok ? 'Website is rebuilding. Live in about 2 minutes.' : 'Deploy hook not set. Use SD Boots → Set Cloudflare deploy hook.', 'SD Boots', 6);
}

function deploy_() {
  const hook = props().getProperty('DEPLOY_HOOK_URL');
  if (!hook) return false;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = UrlFetchApp.fetch(hook, { method: 'post', muteHttpExceptions: true });
      if (res.getResponseCode() < 300) { props().deleteProperty('DIRTY'); return true; }
      console.error('Deploy hook failed', res.getResponseCode(), res.getContentText());
    } catch (err) {
      console.error('Deploy hook error (attempt ' + (attempt + 1) + ')', err);
    }
    Utilities.sleep(2000);
  }
  props().setProperty('DIRTY', '1'); // autoPublish (every 5 min) will try again
  return false;
}

/* ───────────── Web app: used by the website & Stripe ───────────── */
function doGet(e) {
  const p = e.parameter || {};
  if (p.secret !== props().getProperty('API_SECRET')) return out_({ ok: false, error: 'unauthorised' });
  if (p.action === 'csv') {
    const v = SpreadsheetApp.getActive().getSheetByName(STOCK).getDataRange().getDisplayValues();
    const csv = v.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    return ContentService.createTextOutput(csv).setMimeType(ContentService.MimeType.CSV);
  }
  return out_({ ok: false, error: 'unknown action' });
}

function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) {}
  if (body.secret !== props().getProperty('API_SECRET')) return out_({ ok: false, error: 'unauthorised' });
  if (body.action === 'trade') return out_(saveTrade_(body.trade || {}, body.photos || []));
  const sh = SpreadsheetApp.getActive().getSheetByName(STOCK);
  const id = String(body.id || '').toUpperCase();
  const ids = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1)).getValues().flat().map((x) => String(x).toUpperCase());
  const i = ids.indexOf(id);
  if (i < 0) return out_({ ok: false, error: 'not found' });
  const r = i + 2;
  const row = sh.getRange(r, 1, 1, HEADERS.length).getValues()[0];
  const statusText = String(row[col('Status') - 1]).toLowerCase();
  const status = statusText.indexOf('sold') === 0 ? 'sold' : statusText.indexOf('hid') === 0 ? 'hidden' : 'available';
  const price = Number(String(row[col('Price (NZD)') - 1]).replace(/[^0-9.]/g, '')) || 0;

  if (body.action === 'status') return out_({ ok: true, status: status, price: price });

  if (body.action === 'markSold') {
    const lock = LockService.getDocumentLock();
    lock.waitLock(20000);
    try {
      const o = body.order || {};
      const orders = SpreadsheetApp.getActive().getSheetByName(ORDERS);
      const seen = orders.getLastRow() > 1 && orders.getRange(2, 10, orders.getLastRow() - 1).getValues().flat().indexOf(o.session) >= 0;
      if (seen) return out_({ ok: true, duplicate: true }); // Stripe retried; already handled
      sh.getRange(r, col('Status')).setValue('Sold');
      sh.getRange(r, col('Sold Date')).setValue(new Date());
      const boot = [row[col('Brand') - 1], row[col('Model') - 1], 'US ' + row[col('Size (US)') - 1]].filter(String).join(' ');
      if (orders.getRange(1, 11).getValue() !== 'Instagram') orders.getRange(1, 11).setValue('Instagram').setFontWeight('bold');
      orders.appendRow([new Date(), id, boot, o.amount, o.delivery, o.name, o.email, o.phone, o.address, o.session, o.instagram || '']);
      MailApp.sendEmail(NOTIFY_EMAIL, `💰 SOLD on the website: ${boot} (${id})`,
        `${boot} just sold for $${o.amount} (${o.delivery}).\n\nBuyer: ${o.name}\nInstagram: ${o.instagram || '(not given)'}\nEmail: ${o.email}\nPhone: ${o.phone}\nAddress: ${o.address || '(pickup)'}\n\n` +
        (status === 'sold' ? '⚠️ This pair was ALREADY marked sold in the sheet: check for a double sale and refund in Stripe if needed.\n\n' : '') +
        'It has been marked Sold in the sheet and the website is updating.');
    } finally { lock.releaseLock(); }
    deploy_();
    return out_({ ok: true });
  }
  return out_({ ok: false, error: 'unknown action' });
}

/* ───────────── Trade / sell / quote requests ───────────── */
function saveTrade_(t, photos) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(TRADES);
  if (!sh) {
    sh = ss.insertSheet(TRADES);
    sh.getRange(1, 1, 1, TRADE_HEADERS.length).setValues([TRADE_HEADERS]).setFontWeight('bold').setBackground('#0c0c0c').setFontColor('#d4ff3a');
    sh.setFrozenRows(1);
    sh.getRange(2, TRADE_HEADERS.indexOf('Status') + 1, sh.getMaxRows() - 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['New', 'Replied', 'Offer made', 'Done', 'Declined'], true).build());
  }
  // Photos → private Drive folder (not shared publicly)
  let root;
  const rid = props().getProperty('TRADES_FOLDER_ID');
  try { root = rid && DriveApp.getFolderById(rid); } catch (e) {}
  if (!root) { root = DriveApp.createFolder('SD Boots Trade-ins'); props().setProperty('TRADES_FOLDER_ID', root.getId()); }
  const folder = root.createFolder(t.ref + ' ' + (t.name || '') + ' - ' + (t.boot || ''));
  photos.forEach((p, i) => {
    try {
      const blob = Utilities.newBlob(Utilities.base64Decode(p.data), p.type || 'image/jpeg', String(i + 1).padStart(2, '0') + '-' + (p.name || 'photo.jpg'));
      folder.createFile(blob);
    } catch (e) { console.error('photo failed', e); }
  });
  const link = folder.getUrl();
  const safe = (v) => /^[=+\-@]/.test(String(v || '')) ? "'" + v : (v || ''); // stop text being read as a formula
  sh.appendRow([new Date(), t.ref, t.request, safe(t.wanted), safe(t.name), safe(t.location), safe(t.instagram), safe(t.phone), safe(t.email),
    safe(t.boot), t.surface, safe(t.size), t.condition, safe(t.notes), link, 'New']);
  MailApp.sendEmail(NOTIFY_EMAIL, `🔁 New ${t.request.toLowerCase()} request: ${t.boot} (US ${t.size}) from ${t.name}`,
    `${t.request} request ${t.ref}\n\n` +
    (t.request === 'Trade' ? `Wants: ${t.wanted || 'not sure yet'}\n\n` : '') +
    `Boot: ${t.boot}\nSurface: ${t.surface}\nSize: US ${t.size}\nCondition: ${t.condition}\nNotes: ${t.notes || '-'}\n\n` +
    `Name: ${t.name}\nLocation: ${t.location}\nInstagram: ${t.instagram || '-'}\nPhone: ${t.phone || '-'}\nEmail: ${t.email || '-'}\n\n` +
    `Photos (${photos.length}): ${link}\n\nIt's also in the "Trade-ins" tab of the SD Boots Stock sheet.`);
  return { ok: true, ref: t.ref };
}

/* ───────────────────── helpers ───────────────────── */
function col(name) { return HEADERS.indexOf(name) + 1; }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
