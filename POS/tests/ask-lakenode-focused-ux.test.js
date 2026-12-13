'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const chat = read('frontend/modules/ask_lakenode.html');
const settings = new JSDOM(read('frontend/modules/settings_write.html')).window.document.querySelector('#v-pills-ai').outerHTML;
const script = read('frontend/static/script/js/modules/js/ask_lakenode.js');
function setup(admin = true) {
  const dom = new JSDOM(chat + settings);
  const $ = require('jquery')(dom.window), calls = [];
  $.fn.modal = function () { return this; };
  const LakenodePro = { HideSideBarModal() {}, i18n: { t: (_key, fallback) => fallback }, alert() {}, settings: { ai: { load() { calls.push('provider'); } } },
    get(url, done) { calls.push(url); done({ data: url === 'ask-lakenode/status' ? { enabled: true, admin, scope: { license: 'shop', branch_id: 'outlet', user_id: 'user' }, preferences: {} } : [] }); }, request() {} };
  vm.runInNewContext(script, { LakenodePro, $, window: dom.window });
  LakenodePro.asklakenode.bind();
  return { dom, $, LakenodePro, calls, ui: LakenodePro.asklakenode };
}
test('the floating assistant replaces the standalone chat and settings retain history controls', () => {
  const { $ } = setup();
  assert.equal($('#asklakenode, #ask_lakenode_form').length, 0);
  assert.equal($('#v-pills-ai [data-manage-chats]').length, 1);
  assert.doesNotMatch(read('frontend/layouts/sidebar.html'), /href="#\/asklakenode"/);
});
test('model setup and personal history belong to their tabs before access loads', () => {
  const { $, ui } = setup(false);
  assert.equal($('#ask-settings-models #assist_shop_setup').length, 1);
  assert.equal($('#ask-settings-history [data-manage-chats]').length, 1);
  assert.doesNotMatch($('#v-pills-ai').text(), /ask lakenode/i);
  ui.showSettings();
  assert.equal($('#ask-tab-history').attr('aria-selected'), 'true');
  assert.equal($('#ask-settings-history').closest('[hidden]').length, 0);
  assert.equal($('#ask-tab-general').prop('hidden'), true);
});
test('settings gate admin data and lazy load only the selected tab', () => {
  const { $, ui, calls } = setup();
  ui.showSettings();
  assert.deepEqual(calls, ['ask-lakenode/status']);
  ui.settingsTab('knowledge');
  assert.equal($('.ask-settings-panel:not([hidden])').attr('id'), 'ask-settings-knowledge');
  assert.equal($('#ask-tab-knowledge').attr('aria-selected'), 'true');
  assert.equal(calls.at(-1), 'ask-lakenode/documents');
  ui.settingsTab('usage');
  assert.deepEqual(calls.slice(-3), ['provider', 'ask-lakenode/audit', 'ask-lakenode/recovery']);
  const denied = setup(false);
  denied.ui.showSettings(); denied.ui.settingsTab('knowledge');
  assert.deepEqual(denied.calls, ['ask-lakenode/status']);
  assert.equal(denied.$('#ask_lakenode_admin').css('display'), 'none');
});
test('preferences retain form ownership across tabs and save every section', () => {
  const { $, ui, LakenodePro } = setup();
  ui.showSettings(); ui.settingsTab('access');
  let saved;
  LakenodePro.request = options => { saved = JSON.parse(options.data); };
  $('#ask_pref_help_roles').val(['staff']);
  $('#ask_pref_retention').val('90');
  $('#ask_pref_own_semantic').prop('checked', true);
  $('.ask-allowed-action[value="stock_count"]').prop('checked', true);
  $('#ask_lakenode_preferences_form').trigger('submit');
  assert.deepEqual(saved.roles.help, ['staff']); assert.equal(saved.retention_days, 90);
  assert.equal(saved.own_key_semantic, true); assert.deepEqual(saved.allowed_actions, ['stock_count']);
  $('[id^="ask_pref_"],#ask_help_instructions,.ask-allowed-action').each(function () { assert.equal(this.form.id, 'ask_lakenode_preferences_form'); });
});

test('disabled AI Assist never loads protected settings tab APIs', () => {
  const { ui, calls } = setup();
  ui.showSettings();
  ui.setEnabled(false);
  const before = calls.length;
  for (const tab of ['knowledge', 'usage', 'schedules']) ui.settingsTab(tab);
  assert.equal(calls.length, before);
});

test('one AI usage save writes provider settings before assistant preferences', () => {
  const { $, ui, LakenodePro } = setup();
  ui.showSettings(); ui.settingsTab('usage');
  let finishProvider;
  let preferenceWrites = 0;
  LakenodePro.settings.ai.save = done => { finishProvider = done; };
  LakenodePro.request = () => { preferenceWrites++; };
  $('#ask_lakenode_preferences_form').triggerHandler('submit');
  assert.equal($('#ai_save').length, 0);
  assert.equal(preferenceWrites, 0);
  finishProvider();
  assert.equal(preferenceWrites, 1);
});
test('source review escapes untrusted content and publishes only after explicit review', () => {
  const { $, ui, LakenodePro } = setup(); let writes = 0;
  LakenodePro.get = (url, done) => done({ data: url.includes('?review=1') ? { title: 'Draft', content: '<img src=x onerror=alert(1)>', revision: 'r1', status: 'draft' } : [{ _id: 'source', title: 'Draft', kind: 'faq', status: 'draft', revision: 'r1' }, { _id: 'shared', title: 'Guide', origin: 'lakenode-intranet', status: 'published' }] });
  LakenodePro.request = (options, done) => { writes++; assert.equal(JSON.parse(options.data).status, 'published'); done({ type: 'success' }); };
  ui.loadDocuments();
  assert.equal($('#ask_lakenode_documents .ask-doc-review').length, 1);
  assert.equal($('#ask_lakenode_shared_documents .ask-doc-review').length, 1);
  $('#ask_lakenode_documents .ask-doc-review').trigger('click');
  assert.equal(writes, 0); assert.equal($('#ask_source_content img').length, 0);
  assert.match($('#ask_source_content').text(), /<img/);
  $('#ask_source_publish').trigger('click'); assert.equal(writes, 1);
});
test('a late source response cannot replace the document currently being reviewed', () => {
  const { $, LakenodePro } = setup(); const pending = [];
  LakenodePro.get = (_url, done) => pending.push(done);
  $('#ask_lakenode_documents').html('<button class="ask-doc-review" data-id="first">First</button><button class="ask-doc-review" data-id="second">Second</button>');
  $('.ask-doc-review').eq(0).trigger('click'); $('.ask-doc-review').eq(1).trigger('click');
  pending[1]({ data: { title: 'Second', content: 'Second content', status: 'draft' } });
  pending[0]({ data: { title: 'First', content: 'First content', status: 'draft' } });
  assert.match($('#ask_source_title').text(), /^Second/);
  assert.equal($('#ask_source_content').text(), 'Second content');
  assert.equal($('#ask_source_publish').length, 1);
});
