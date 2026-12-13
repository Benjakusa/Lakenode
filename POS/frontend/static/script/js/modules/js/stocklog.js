LakenodePro.stocklogs = {
    change: function (row) {
        var balances = [row.opening_balance,row.closing_balance];
        if (balances.every(function (value) { return value != null && String(value).trim() && Number.isFinite(Number(value)); })) {
            return Number((Number(row.closing_balance) - Number(row.opening_balance)).toFixed(3));
        }
        return null;
    },
    quantity: function (value) {
        if (value == null || value === '') { return value; }
        var number = Number(value);
        return Number.isFinite(number) ? Number(number.toFixed(3)) : value;
    },
    /* Deep link #/stocklogs/<id>: land on the ledger with that movement
       open in the right pane - the item's own page is a link inside,
       never a redirect (owner rule). Recognises the echo of its own
       setHash and does nothing. */
    showDetails: function (id) {
        if (LakenodePro.listDoc.activeId('stocklogs') === String(id)
            && $('#stocklogs_detail_card').is(':visible')) { return; }
        LakenodePro.stocklogs._chrome();
        LakenodePro.stocklogs.loadList(1);
        LakenodePro.listDoc.open({ key: 'stocklogs', id: id, title: LakenodePro.i18n.t('lang_movement', 'Movement') });
        LakenodePro.get('stocklogs/' + id, function (response) {
            var d = response && response.data;
            if (response.type !== 'success' || !d) {
                LakenodePro.listDoc.body('stocklogs', '<div class="text-danger p-3"><lang class="lang_could_not_open_this_movement">Could not open this movement.</lang></div>');
                return;
            }
            LakenodePro.listDoc.title('stocklogs', d.item_name || 'Movement');
            LakenodePro.listDoc.body('stocklogs', LakenodePro.stocklogs._docBody({
                process: d.process,
                qty: d.item_quantity,
                opening: d.opening_balance !== 'N/A' ? d.opening_balance : null,
                closing: d.closing_balance,
                reference: d.reference,
                by: d.changed_by,
                date: LakenodePro.convertDate(d.created_date),
                item_id: d.view_item_id
            }));
            LakenodePro.stocklogs._aclDoc();
        }, function () {
            LakenodePro.listDoc.body('stocklogs', '<div class="text-danger p-3"><lang class="lang_could_not_open_this_movement">Could not open this movement.</lang></div>');
        });
    },
    /* The pane draws AFTER the login-time ACL sweep - its links to the
       bill, the purchase and the item must obey the same gates the menu
       does, so every render re-scans the three modules it can point at. */
    _aclDoc: function () {
        LakenodePro.ACLForModule('sales');
        LakenodePro.ACLForModule('receiving');
        LakenodePro.ACLForModule('item');
    },
    /* Row click: the pane fills straight from the row the list holds. */
    openDoc: function (logId) {
        var r = (LakenodePro.stocklogs._lastRows || []).filter(function (x) { return String(x._id) === String(logId); })[0];
        if (!r) { return; }
        var n = LakenodePro.stocklogs.change(r);
        LakenodePro.listDoc.open({
            key: 'stocklogs',
            id: r._id,
            title: r.item_name,
            body: LakenodePro.stocklogs._docBody({
                process: r.process,
                note: r.note,
                change: n,
                opening: r.opening_balance,
                closing: r.closing_balance,
                reference: r.reference,
                by: r.changed_by,
                date: LakenodePro.convertDate(r.string_date),
                item_id: r.view_item_id
            })
        });
        LakenodePro.stocklogs._aclDoc();
    },
    _docBody: function (o) {
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        var change = '—';
        if (o.change != null) {
            change = '<span style="color:' + (o.change < 0 ? 'var(--theme-danger-color, #c0392b)' : 'var(--theme-success-color, #1a7f37)') + ';">'
                + (o.change > 0 ? '+' : '') + LakenodePro.stocklogs.quantity(o.change) + '</span>';
        } else if (o.qty != null) {
            change = esc(LakenodePro.stocklogs.quantity(o.qty));
        }
        /* The reference IS a document - a bill number for sale movements, a
           purchase number for receivings - so it links to its record
           (owner: "have option go to sale record as well"). */
        var refLine = '';
        if (o.reference) {
            var refTarget = /sale/i.test(o.process || '') ? 'sale'
                : /receiving|purchase/i.test(o.process || '') ? 'purchase' : '';
            refLine = refTarget
                ? '<div><a href="javascript:void(0)" data-module="' + (refTarget === 'sale' ? 'sales' : 'receiving') + '" data-access="read||write||delete"'
                    + ' onclick="LakenodePro.stocklogs.openReference(\'' + refTarget + '\', \'' + esc(o.reference) + '\');">'
                    + esc(o.reference) + ' &rarr;</a>'
                    + '<span class="q-muted" style="margin-left:6px;">' + (refTarget === 'sale' ? 'the bill' : 'the purchase') + '</span></div>'
                : '<div class="q-muted">Ref: ' + esc(o.reference) + '</div>';
        }
        return LakenodePro.listDoc.stats([
            { v: change, l: LakenodePro.i18n.t('lang_change', 'Change') },
            { v: o.opening != null ? esc(LakenodePro.stocklogs.quantity(o.opening)) : null, l: LakenodePro.i18n.t('lang_opening_2', 'Opening') },
            { v: o.opening != null ? esc(LakenodePro.stocklogs.quantity(o.closing)) : null, l: LakenodePro.i18n.t('lang_closing_2', 'Closing') }
        ])
            + LakenodePro.listDoc.grid([
                { label: LakenodePro.i18n.t('lang_movement', 'Movement'), lines: [
                    '<div>' + esc(o.process) + '</div>',
                    o.note ? '<div class="q-muted">' + esc(o.note) + '</div>' : ''
                ] },
                { label: LakenodePro.i18n.t('lang_reference_title', 'Reference'), lines: [refLine] },
                { label: LakenodePro.i18n.t('lang_recorded', 'Recorded'), lines: [
                    o.by ? '<div>' + esc(o.by) + '</div>' : '',
                    o.date ? '<div class="q-muted">' + esc(o.date) + '</div>' : ''
                ] }
            ])
            + (o.item_id
                ? LakenodePro.listDoc.link('Open item in Item List', "hasher.setHash('items/" + esc(o.item_id) + "');",
                    'data-module="item" data-access="read||write||delete"')
                : '');
    },
    /* Resolve a reference number to its document and land on it - the
       ledger stores the NUMBER, the pages navigate by id. */
    /* The item pane's door: the full ledger for ONE item, with the filter
       strip open so the date range is one click away (owner: the pane shows
       only recent - the search lives HERE, not duplicated in the pane). */
    filterItem: function (item) {
        this.mountFilters();
        var state = LakenodePro.listFilter.state('stocklogs');
        state.search = '';
        state.itemLabel = item.name;
        state.extra.view_item_id = item.id;
        LakenodePro.listFilter.render('stocklogs');
        this.loadList(1);
    },
    openForItem: function (name) {
        hasher.setHash('stocklogs');
        setTimeout(function () {
            LakenodePro.stocklogs.mountFilters();
            LakenodePro.listFilter.preset('stocklogs', { search: name, field: 'item_name', exact: true });
        }, 200);
    },
    openReference: function (kind, ref) {
        var exact = String(ref).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (kind === 'sale') {
            LakenodePro.get({
                url: 'sales',
                data: { page: 1, limit: 1, filters: JSON.stringify({ sales_id: { $regex: '^' + exact + '$', $options: 'i' } }) }
            }, function (r) {
                var row = r && r.data && r.data.list && r.data.list[0];
                var id = row && (row._id && row._id.$oid ? row._id.$oid : row._id);
                if (id) { hasher.setHash('sales/' + id); }
                else { LakenodePro.alert('warning', LakenodePro.i18n.t('lang_that_bill_is_not_in_sales_history_any_more', 'That bill is not in Sales History any more')); }
            }, function () { LakenodePro.alert('warning', LakenodePro.i18n.t('lang_could_not_look_up_the_bill', 'Could not look up the bill')); });
            return;
        }
        LakenodePro.get({
            url: 'receivings',
            data: { page: 1, limit: 1, filters: JSON.stringify({ receiving_id: { $regex: '^' + exact + '$', $options: 'i' } }) }
        }, function (r) {
            var row = r && r.data && r.data.list && r.data.list[0];
            var id = row && (row._id && row._id.$oid ? row._id.$oid : row._id);
            if (id) { hasher.setHash('purchaseorders/' + id); }
            else { LakenodePro.alert('warning', LakenodePro.i18n.t('lang_that_purchase_is_not_on_record_any_more', 'That purchase is not on record any more')); }
        }, function () { LakenodePro.alert('warning', LakenodePro.i18n.t('lang_could_not_look_up_the_purchase', 'Could not look up the purchase')); });
    },
    showModuleDetails: function (id) {
        hasher.setHash('items/' + id);
    },

    _page: 1,
    PAGE_SIZE: 25,
    _lastRows: [],
    _chrome: function () {
        LakenodePro.HideSideBarModal();
        $('.page_loader,#osk-container').hide();
        $('.nav-link-active,.tab-pane-active,.dropdown-item').removeClass('active');
        $('.vertical-menu li a').removeClass('active');
        $('#v-pills-inventory-tab,#stockReport_page').addClass('active');
        $('#v-pills-inventory').addClass('show active');
        $('.page-title-box,#stocklogs').show();
        LakenodePro.inventorycounts.mountSection('logs');
        $('.dashboard_img_menu').hide();
        $('#image_sidebar_inventory').show();
    },
    showDataTablePage: function () {
        LakenodePro.stocklogs._chrome();
        var item = LakenodePro.palette?.takeItem('stocklogs');
        if (item) return LakenodePro.stocklogs.filterItem(item);
        LakenodePro.stocklogs.loadList(1);
    },
    mountFilters: function (force) {
        if (!$('#stocklogs_filter_panel').length) { return; }
        if (!force && $('#stocklogs_filter_panel').data('mounted')) { return; }
        $('#stocklogs_filter_panel').data('mounted', true);
        LakenodePro.listFilter.mount({
            onRefresh: function () { return LakenodePro.stocklogs.loadList(); },
            key: 'stocklogs',
            primaryControls: function(row, state) {
                var item = $('<input type="search" class="form-control form-control-sm lf-primary" aria-label="Item" data-t-aria-label="lang_newitem_title" placeholder="Item name" data-t-placeholder="lang_item_name">')
                    .val(state.extra.view_item_id ? state.itemLabel : '').appendTo(row);
                LakenodePro.listFilter.entityPicker(item, 'items', function (id,label) {
                    state.itemLabel = label;
                    LakenodePro.listFilter.setExtra('stocklogs','view_item_id',id);
                });
                var sort = $('<select class="form-control form-control-sm lf-primary" aria-label="Sort stock movements" data-t-aria-label="lang_sort_stock_movements">').appendTo(row);
                [['','Newest first'],['decrease','Largest decrease'],['increase','Largest increase']].forEach(function(pair){
                    sort.append($('<option>').val(pair[0]).text(pair[1]));
                });
                sort.val(LakenodePro.stocklogs.movementSort || '').on('change',function(){
                    LakenodePro.stocklogs.movementSort=this.value;LakenodePro.stocklogs.loadList(1);
                });
            },
            rows: '#stocklogs_list_rows',
            container: '#stocklogs_filter_panel',
            appliedContainer: '#stocklogs_applied',
            button: '#stocklogs_filter_btn',
            searchPlaceholder: LakenodePro.i18n.t('lang_search_item_activity_or_reference', 'Search item, activity or reference'),
            defaultPreset: 'today',
            dateField: LakenodePro.i18n.t('lang_stock_date', 'Stock date'),
            searchFields: [
                { value: 'all', label: LakenodePro.i18n.t('lang_all_fields', 'All fields') },
                { value: 'item_name', label: LakenodePro.i18n.t('lang_newitem_title', 'Item') },
                { value: 'process', label: LakenodePro.i18n.t('lang_activity_2', 'Activity') },
                { value: 'reference', label: LakenodePro.i18n.t('lang_reference_title', 'Reference') }
            ],
            onChange: function () { LakenodePro.stocklogs.loadList(1); }
        });
    },
    /* The Movement dropdown narrows `process` server-side: every log's
       process names its door (Add Receiving, Edit Sale, Delete Item ...),
       so a family is one regex, not a list to keep in step. */
    MOVES: {
        purchases: { label: 'Purchases', t: 'lang_po_title', re: 'Receiving|Purchase' },
        sales: { label: 'Sales', t: 'lang_rgrp_sales', re: 'Sale' },
        items: { label: 'Item edits', t: 'lang_item_edits', re: 'Item' }
    },
    setMove: function (key) {
        var m = LakenodePro.stocklogs.MOVES[key];
        $('#stocklogs_move_dd').text(m
            ? LakenodePro.i18n.t(m.t, m.label)
            : LakenodePro.i18n.t('lang_report_all', 'All'));
        LakenodePro.stocklogs.mountFilters();
        LakenodePro.listFilter.setExtra('stocklogs', 'process',
            m ? { $regex: m.re, $options: 'i' } : '');
    },
    loadList: function (page) {
        LakenodePro.stocklogs.mountFilters();
        var self = LakenodePro.stocklogs;
        if (page) { self._page = page; }
        var filters = LakenodePro.listFilter.legacyFilters('stocklogs', { dateKey: 'date' });
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        LakenodePro.listFilter.request('stocklogs', {
            url: 'stocklogs',
            data: { movementSort:self.movementSort, page: self._page, limit: self.PAGE_SIZE, filters: JSON.stringify(filters) }
        }, function (response) {
            var data = (response && response.data) || {};
            var list = data.list || [];
            self._lastRows = list;
            if (!list.length) {
                var filtered = LakenodePro.listFilter.activeCount('stocklogs') > 0;
                $('#stocklogs_list_rows').html('<div class="text-center text-muted p-t-20 p-b-20">'
                    + (filtered ? LakenodePro.i18n.t('lang_no_movements_match_this_filter', 'No movements match this filter.') : LakenodePro.i18n.t('lang_no_stock_movements_yet_receive_or_sell_an', 'No stock movements yet - receive or sell an item and its trail starts here.')) + '</div>');
                $('#stocklogs_list_paging').html('');
                return;
            }
            var html = '<div class="table-responsive"><table class="table table-borderless">'
                + '<thead><tr><th><lang class="lang_newitem_title">Item</lang></th><th><lang class="lang_movement">Movement</lang></th><th class="il-col-ref"><lang class="lang_reference_title">Reference</lang></th>'
                + '<th class="il-col-by"><lang class="lang_by">By</lang></th><th class="il-col-date"><lang class="lang_date_title">Date</lang></th>'
                + '<th class="text-right il-col-bal"><lang class="lang_opening_2">Opening</lang></th><th class="text-right"><lang class="lang_change">Change</lang></th>'
                + '<th class="text-right il-col-bal"><lang class="lang_closing_2">Closing</lang></th></tr></thead><tbody>';
            list.forEach(function (r) {
                var n = LakenodePro.stocklogs.change(r);
                var note = r.note ? '<div class="q-muted" style="font-size:11.5px; white-space:normal;">' + esc(r.note) + '</div>' : '';
                html += '<tr class="md-row stocklogs-row highlight-select'
                    + (LakenodePro.listDoc.activeId('stocklogs') === String(r._id) ? ' is-active' : '') + '" data-id="' + esc(r._id) + '" style="cursor:pointer;">'
                    + '<td>' + esc(r.item_name) + '</td>'
                    + '<td>' + esc(r.process) + note + '</td>'
                    + '<td class="il-col-ref q-muted">' + esc(r.reference || '-') + '</td>'
                    + '<td class="il-col-by">' + esc(r.changed_by || '-') + '</td>'
                    + '<td class="il-col-date">' + esc(LakenodePro.convertDate(r.string_date)) + '</td>'
                    + '<td class="text-right il-col-bal q-muted">' + esc(self.quantity(r.opening_balance)) + '</td>'
                    + '<td class="text-right" style="color:' + (n < 0 ? 'var(--theme-danger-color, #c0392b)' : 'var(--theme-success-color, #1a7f37)') + ';">'
                    + (n == null ? '—' : (n > 0 ? '+' : '') + n) + '</td>'
                    + '<td class="text-right il-col-bal q-muted">' + esc(self.quantity(r.closing_balance)) + '</td>'
                    + '</tr>';
            });
            html += '</tbody></table></div>';
            $('#stocklogs_list_rows').html(html);
            self.renderPager(Number(data.total) || list.length);
        }, function () {
            $('#stocklogs_list_rows').html('<div class="text-center text-muted p-t-20 p-b-20"><lang class="lang_could_not_load_the_stock_ledger_try_again">Could not load the stock ledger - try again.</lang></div>');
        });
    },
    renderPager: function (total) {
        var self = LakenodePro.stocklogs;
        var p = self._page, size = self.PAGE_SIZE;
        var pages = Math.ceil(total / size) || 1;
        var label = total + ' ' + (total === 1 ? LakenodePro.i18n.t('lang_movement_2', 'movement') : LakenodePro.i18n.t('lang_movements', 'movements'));
        if (pages > 1) { label = 'Page ' + p + ' of ' + pages + ' · ' + label; }
        var btn = function (to, text, off, cls) {
            return '<button type="button" class="btn btn-sm ' + (cls || 'btn-secondary-rgba') + ' q-pg-btn"' + (off ? ' disabled' : '')
                + ' onclick="LakenodePro.stocklogs.goPage(' + to + ');">' + text + '</button>';
        };
        var html = '';
        if (pages > 1) {
            html += btn(p - 1, '&laquo;', p <= 1);
            var end = Math.min(pages, Math.max(1, p - 2) + 4);
            var start = Math.max(1, end - 4);
            for (var n = start; n <= end; n++) {
                html += '<span class="q-pg-num">' + btn(n, n, false, n === p ? 'btn-primary-rgba' : 'btn-secondary-rgba') + '</span>';
            }
        }
        html += '<span class="q-pg-count">' + label + '</span>';
        if (pages > 1) { html += btn(p + 1, '&raquo;', p >= pages); }
        $('#stocklogs_list_paging').html(html);
    },
    goPage: function (n) {
        if (!n || n < 1) { return; }
        LakenodePro.stocklogs._page = n;
        LakenodePro.stocklogs.loadList();
    },
    _csvSpec: function () {
        return {
            head: ['Item', 'Movement', 'Note', 'Reference', 'By', 'Date', 'Opening', 'Change', 'Closing'],
            map: function (r) {
                return [r.item_name, r.process, r.note || '', r.reference || '', r.changed_by || '',
                    LakenodePro.convertDate(r.string_date), LakenodePro.stocklogs.quantity(r.opening_balance), LakenodePro.stocklogs.change(r), LakenodePro.stocklogs.quantity(r.closing_balance)];
            }
        };
    },
    exportCsv: function () {
        var spec = LakenodePro.stocklogs._csvSpec();
        LakenodePro.listExport.save(
            [spec.head].concat((LakenodePro.stocklogs._lastRows || []).map(spec.map)), 'inventory-logs.csv');
    },
    /* Everything matching the CURRENT filter, paged through the same
       endpoint the list reads - never a shapeless full dump. */
    exportAllCsv: function () {
        var spec = LakenodePro.stocklogs._csvSpec();
        LakenodePro.listExport.all({
            url: 'stocklogs',
            params: function (page, limit) {
                return { movementSort:LakenodePro.stocklogs.movementSort, page: page, limit: limit, filters: JSON.stringify(LakenodePro.listFilter.legacyFilters('stocklogs', { dateKey: 'date' })) };
            },
            head: spec.head,
            map: spec.map,
            filename: 'inventory-logs.csv'
        });
    },
    /* The Recycle Bin's preview door (settings.js viewRecycleBinDetails):
       a deleted log's item may no longer exist, so its facts open in the
       modal rather than a cross-link. The list itself never calls this. */
    viewStockData: function (response) {
        $('#view_stock_log').modal('show');
        var data = response.data;
        if (data.opening_balance === 'N/A' || data.closing_balance === 'N/A') {
            $('.hiddenText').hide();
        } else {
            $('.hiddenText').show();
        }
        $.each(data, function (key, val) {
            if (val === '') {
                $('#view_stock_' + key).text('');
            } else {
                $('#view_stock_' + key).text(val);
            }
        });
        var updateCreateDate = LakenodePro.convertDate(data.created_date);
        $('#view_stock_date').text(updateCreateDate);
    },
    /*Display the low stock of item details like  only display below 10 available quantity of each item */
    viewLowStockDashboard: function () {
        // Login and checkout also refresh the bell. Restricted cashiers must
        // not make inventory-only requests merely to open their workspace.
        if (!LakenodePro.aclLoaded() || !LakenodePro.checkAccess('item', 'read')) {
            $('.lowstock-section').hide();
            if (LakenodePro.bellFeed) LakenodePro.bellFeed.setLowStock(0);
            return;
        }
        if (LakenodePro.expiryReminders) LakenodePro.expiryReminders.refresh();
        var notificationValue = localStorage.getItem("notificationrange");
        var params = {
            url: 'items/quantityCount',
            data: {
                notificationrange: notificationValue
            }
        };
        LakenodePro.get(params, function (response) {
            if (response.type === 'success') {
                var data = response.data;
                LakenodePro.bellFeed.setLowStock(data.count);
                var totalCount = parseInt(data.count);
                $('#list_lowstock_name').html('');
                $(data.list).each(function (key, val) {
                    var $item = $('<li class="media dropdown-item"></li>');
                    $('<span class="badge badge-secondary-inverse"></span>').text(key + 1).appendTo($item);
                    $item.append(document.createTextNode('\u00a0\u00a0'));
                    var $body = $('<div class="media-body"></div>').appendTo($item);
                    $('<h5 class="action-title" width="30%"></h5>')
                        .text(LakenodePro.textOverflowEllipsis(val.name, 30, true))
                        .appendTo($body);
                    $('<p><span class="timing"></span></p>')
                        .find('.timing').text(val.date).end()
                        .appendTo($body);
                    $('#list_lowstock_name').append($item);
                });
                // The bell is the ONE notification centre now (activity feed +
                // push opt-in live in the same dropdown), so zero low stock
                // only hides the low-stock SECTION - it must never strip the
                // dropdown behaviour off the bell like it used to.
                if (totalCount === 0) {
                    $('.lowstock-section').hide();
                } else {
                    $('.lowstock-section').show();
                }
                let loader = $(".loader-login");
                loader.find(".loadingSpinner:first").remove();
            } else {
                LakenodePro.alert(response.type, response.message);
            }
        }, function (xhr) {
            var response = jQuery.parseJSON(xhr.responseText);
            LakenodePro.alert(response.type, response.message);
        });
    }
};

/* Filter button + Movement dropdown + the row's peek (details first, in
   place - owner: "dont redirect to item page or sales page. show details
   first may give link inside"). */
$(document).on('click', '#stocklogs_filter_btn', function () {
    LakenodePro.stocklogs.mountFilters(true);
    LakenodePro.listFilter.toggle('stocklogs');
});
$(document).on('click', '.il-move-opt', function () {
    LakenodePro.stocklogs.setMove($(this).data('move'));
});
$(document).on('click', '#stocklogs_list_rows tr.stocklogs-row', function () {
    LakenodePro.stocklogs.openDoc($(this).data('id'));
});
