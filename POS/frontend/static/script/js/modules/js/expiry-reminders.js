/* Product expiry reminders belong to core inventory, independent of extensions. */
LakenodePro.expiryReminders = (function () {
    var initialized = false, activeBranch = null;
    function error() { LakenodePro.alert('error', LakenodePro.i18n.t('lang_expiry_load_failed', 'Could not load expiry reminders. Please try again.')); }
    function refresh() {
        var branch = LakenodePro.local.get('branch_id_set');
        if (activeBranch !== branch) { activeBranch = branch; LakenodePro.bellFeed._expiryCount = 0; LakenodePro.bellFeed._expirySignature = ''; $('#expiry_bell_section').hide(); LakenodePro.bellFeed._badge(); }
        if (!branch || !LakenodePro.bellFeed._can(['item', 'read'])) { $('#expiry_bell_section').hide(); return; }
        LakenodePro.get({ url: 'items/expiryReminders' }, function (r) {
            if (branch !== LakenodePro.local.get('branch_id_set') || r.type !== 'success') return;
            var data = r.data, signature = branch + ':' + data.today + ':' + data.total + ':' + data.rows.map(function (row) { return row.id + ':' + row.expiryDate; }).join(',');
            var seen = LakenodePro.local.get('expiry_reminders_seen') === signature;
            LakenodePro.bellFeed._expiryCount = data.enabled && !seen ? data.total : 0;
            LakenodePro.bellFeed._expirySignature = signature;
            LakenodePro.bellFeed._badge();
            $('#expiry_bell_section').toggle(data.enabled && data.total > 0);
            $('#expiry_bell_link').text(LakenodePro.i18n.t('lang_expiry_reminders', 'Expiry reminders') + ' (' + data.total + ')');
        }, function () {});
    }
    return {
        open: function () { window.location.hash = '#/expiryreport'; },
        refresh: refresh,
        init: function () {
            if (initialized) return; initialized = true;
            if (!$('#expiry_bell_section').length) $('<div id="expiry_bell_section" class="dropdown-item" style="display:none"><button type="button" id="expiry_bell_link" class="btn btn-outline-primary btn-block"></button></div>').insertAfter('#bell_feed_list');
            $('#expiry_bell_link').off('click.expiry').on('click.expiry', function () { $('#notoficationlink').dropdown('hide'); LakenodePro.expiryReminders.open(); });
            $('#dropdown-notification').on('shown.bs.dropdown.expiry', function () {
                LakenodePro.local.set('expiry_reminders_seen', LakenodePro.bellFeed._expirySignature || '');
                LakenodePro.bellFeed._expiryCount = 0; LakenodePro.bellFeed._badge(); refresh();
            });
            refresh();
            window.setInterval(function () { if (!document.hidden) refresh(); }, 300000);
        }
    };
})();
