LakenodePro.categories = {
    setCatTileColor: function (color) {
        $('#category_tile_color').val(color || '');
        $('#category_tile_shapes').css('--record-shape-color', color || 'var(--theme-primary-color)');
        $('#category_tile_swatches .tile-swatch').removeClass('is-picked').attr('aria-pressed', 'false').filter(function () {
            return ($(this).data('color') || '') === (color || '');
        }).addClass('is-picked').attr('aria-pressed', 'true');
    },
    setCatTileShape: function (shape) {
        $('#category_tile_shape').val(shape || '');
        $('#category_tile_shapes .tile-shape').removeClass('is-picked').attr('aria-pressed', 'false').filter(function () {
            return ($(this).data('shape') || '') === (shape || '');
        }).addClass('is-picked').attr('aria-pressed', 'true');
    },
    categoryAction: 'add',
    showAdd: function () {
        LakenodePro.HideSideBarModal();
        $('#category_discount').hide();
        $('.nav-link-active,.tab-pane-active,.dropdown-item').removeClass('active');
        $(".vertical-menu li a").removeClass("active");
        $(".vertical-layout").removeClass("toggle-menu");
        $('#v-pills-inventory-tab,.category_new_shortcut').addClass('active');
        $('#v-pills-inventory').addClass('show active');
        $('.vertical-menu li a#view_categories_page').addClass('active');
        LakenodePro.showAddModal('category');
        LakenodePro.categories.addCategoryButton();
        $('#category_reset').show();
        $('.category_edit_reset').hide();
        $('.add_new_tooltip').tooltip("hide");
        if (LakenodePro.categories.categoryAction === 'edit') {
            LakenodePro.categories.categoryClearForm();
        }
        LakenodePro.categories.categoryAction = 'add';
    },
    showEdit: function (id) {
        var loader = $(".loader-category");
        loader.find(".loadingSpinner:first").remove();
        LakenodePro.showEditModal('categories');
        LakenodePro.categories.editCategory(id);
        $('#v-pills-inventory').addClass('show active');
        $('#category_discount').show();
        $('#category_reset').hide();
        $('.category_edit_reset').show();
        $('.category_edit_reset').attr("id", id);
        LakenodePro.categories.categoryAction = 'edit';
    },
    showDelete: function (id) {
        LakenodePro.deleteTableRowData(id, 'categories');
    },
    /* Deep link #/categories/<id>: the list with that category open in
       the right pane. Recognises its own setHash echo. */
    showDetails: function (id) {
        if (LakenodePro.listDoc.activeId('categories') === String(id)
            && $('#categories_detail_card').is(':visible')) { return; }
        LakenodePro.categories._chrome();
        LakenodePro.categories.loadList(1);
        LakenodePro.categories.openDoc(id);
    },
    openDoc: function (id) {
        var self = LakenodePro.categories;
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        var actions = '<button type="button" class="btn btn-sm btn-light" data-module="category" data-access="write" data-toggle="tooltip" title="Edit this category" data-t-title="lang_edit_this_category" aria-label="Edit" data-t-aria-label="lang_edit_title"'
            + ' onclick="hasher.setHash(\'categories/' + esc(id) + '/edit\');"><i class="feather icon-edit-2"></i></button>'
            + '<button type="button" class="btn btn-sm btn-light" data-module="category" data-access="delete" data-toggle="tooltip" title="Delete this category" data-t-title="lang_delete_this_category" aria-label="Delete" data-t-aria-label="lang_delete"'
            + ' onclick="LakenodePro.listDoc.close(\'categories\'); hasher.setHash(\'categories/' + esc(id) + '/delete\');"><i class="feather icon-trash-2"></i></button>';
        var r = (self._lastRows || []).filter(function (x) { return String(x._id) === String(id); })[0];
        if (r) {
            LakenodePro.listDoc.open({ key: 'categories', id: id, title: r.name, actions: actions, body: self._docBody(r) });
            LakenodePro.ACLForModule('category');
            self.loadActivity(id);
            return;
        }
        LakenodePro.listDoc.open({ key: 'categories', id: id, title: LakenodePro.i18n.t('lang_newcategory_title', 'Category'), actions: actions });
        LakenodePro.ACLForModule('category');
        LakenodePro.get('categories/' + id, function (response) {
            var d = response && response.data;
            if (response.type !== 'success' || !d) {
                LakenodePro.listDoc.body('categories', '<div class="text-danger p-3"><lang class="lang_could_not_open_this_category">Could not open this category.</lang></div>');
                return;
            }
            d._id = d._id || id;
            LakenodePro.listDoc.title('categories', d.name || 'Category');
            LakenodePro.listDoc.body('categories', self._docBody(d));
            self.loadActivity(id);
        }, function () {
            LakenodePro.listDoc.body('categories', '<div class="text-danger p-3"><lang class="lang_could_not_open_this_category">Could not open this category.</lang></div>');
        });
    },
    _docBody: function (r) {
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        var currency = LakenodePro.local.get('currencySign');
        var discount = (Number(r.discount_amount) > 0)
            ? currency + ' ' + r.discount_amount
            : (Number(r.discount_percentage) > 0 ? r.discount_percentage + ' %' : '-');
        var shape = r.tile_shape === 'circle' ? 'border-radius:50%;' : 'border-radius:8px;';
        var ground = r.tile_color || 'var(--theme-secondary-color, #8896ab)';
        var chip = (r.image && r.image !== 'category.svg')
            ? '<img src="' + esc(r.image) + '" style="width:56px; height:56px; object-fit:cover; border-radius:8px; flex:0 0 56px;" alt="">'
            : '<span style="display:inline-flex; width:56px; height:56px; ' + shape
                + 'background:' + esc(ground) + '; color:#fff; font-weight:700; font-size:22px; align-items:center; justify-content:center; flex:0 0 56px;">'
                + esc(String(r.name || '?').trim().charAt(0).toUpperCase()) + '</span>';
        return '<div style="display:flex; gap:20px; align-items:flex-start;">'
            + chip
            + '<div style="flex:1 1 auto; min-width:0;"><div class="s-doc-stats" id="cg_doc_stats">'
            + '<div class="s-stat"><div class="s-stat-value">' + (r.items_count == null ? '—' : esc(String(r.items_count))) + '</div>'
            + '<div class="s-stat-label">' + (r.items_count === 1 ? LakenodePro.i18n.t('lang_newitem_title', 'Item') : LakenodePro.i18n.t('lang_itemdetail_title', 'Items')) + '</div></div>'
            + '<div class="s-stat"><div class="s-stat-value">' + esc(discount) + '</div><div class="s-stat-label"><lang class="lang_discount_title">Discount</lang></div></div>'
            + '</div></div></div>'
            + LakenodePro.listDoc.grid([
                { label: LakenodePro.i18n.t('lang_about', 'About'), lines: [
                    r.description ? '<div>' + esc(r.description) + '</div>' : '<div class="q-muted"><lang class="lang_no_description">No description</lang></div>'
                ] },
                { label: LakenodePro.i18n.t('lang_on_record', 'On record'), lines: [
                    r.created_date ? '<div class="q-muted">Added ' + esc(LakenodePro.convertDate(r.created_date)) + '</div>' : '',
                    r.updated_date ? '<div class="q-muted">Updated ' + esc(LakenodePro.convertDate(r.updated_date)) + '</div>' : ''
                ] }
            ])
            + '<div class="q-label" style="margin-top:18px;"><lang class="lang_recent_sales">Recent sales</lang></div>'
            + '<div id="cg_doc_sales" class="q-muted" style="font-size:13px;"><lang class="lang_loading_4">Loading ...</lang></div>';
    },
    /* The category's sales weight + latest bills, straight from the same
       report door the old slide-over read - IN the pane now (owner: no
       pop-ups; the design is the dossier). */
    loadActivity: function (id) {
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        var cur = LakenodePro.local.get('currencySign');
        LakenodePro.get({
            url: 'sales/categorySaleDetails',
            data: { page: 1, limit: 5, category_id: id, branch: [LakenodePro.local.get('branch_id_set')] }
        }, function (response) {
            var t = response && response.data && response.data.table && response.data.table.data;
            var list = (t && t.list) || [];
            var total = (t && Number(t.total)) || 0;
            var value = response && response.data && response.data.sale_amount != null
                ? Number(response.data.sale_amount) : null;
            if (!list.length) {
                $('#cg_doc_sales').html(LakenodePro.i18n.t('lang_no_sales_in_this_category_yet', 'No sales in this category yet.'));
                return;
            }
            var pageValue = 0;
            var rows = list.map(function (r) {
                pageValue += Number(r.items_total) || 0;
                var saleId = r._id && r._id.$oid ? r._id.$oid : r._id;
                return '<tr class="cg-doc-sale-row" data-id="' + esc(saleId) + '" style="cursor:pointer;">'
                    + '<td>' + esc(r.sales_id) + '</td>'
                    + '<td class="q-muted">' + esc(r.string_date ? LakenodePro.convertDate(r.string_date) : '') + '</td>'
                    + '<td>' + esc(r.sale_process || 'Add') + '</td>'
                    + '<td class="text-right">' + esc(/^[A-Z]{3}$/.test(r.currencyCode || '') ? r.currencyCode : cur) + '&nbsp;' + (Number(r.items_total) || 0).toFixed(Number.isInteger(r.currencyDigits) && r.currencyDigits >= 0 && r.currencyDigits <= 4 ? r.currencyDigits : 2) + '</td>'
                    + '</tr>';
            }).join('');
            var summary = Array.isArray(response.data.currency_totals) ? response.data.currency_totals.map(function (group) {
                var code = /^[A-Z]{3}$/.test(group.currencyCode || '') ? group.currencyCode : cur;
                var digits = Number.isInteger(group.currencyDigits) && group.currencyDigits >= 0 && group.currencyDigits <= 4 ? group.currencyDigits : 2;
                return code + ' ' + (Number(group.total) || 0).toFixed(digits);
            }).join(' · ') || cur + ' 0.00' : cur + ' ' + (value != null ? value.toFixed(2) : pageValue.toFixed(2));
            $('#cg_doc_stats').append(
                '<div class="s-stat"><div class="s-stat-value">' + total + '</div>'
                + '<div class="s-stat-label">' + (total === 1 ? LakenodePro.i18n.t('lang_newsale_title', 'Sale') : LakenodePro.i18n.t('lang_rgrp_sales', 'Sales')) + '</div></div>'
                + '<div class="s-stat"><div class="s-stat-value">' + esc(summary) + '</div>'
                + '<div class="s-stat-label">Sold' + (value == null && total > list.length ? ' (last ' + list.length + ')' : '') + '</div></div>');
            $('#cg_doc_sales').removeClass('q-muted').html(
                '<table class="q-items s-doc-purchases-table"><thead><tr>'
                + '<th><lang class="lang_bill">Bill #</lang></th><th><lang class="lang_date_title">Date</lang></th><th><lang class="lang_process_title">Process</lang></th><th class="text-right"><lang class="lang_total_title">Total</lang></th>'
                + '</tr></thead><tbody>' + rows + '</tbody></table>');
        }, function () {
            $('#cg_doc_sales').html(LakenodePro.i18n.t('lang_sales_history_unavailable', 'Sales history unavailable.'));
        });
    },
    /* The name the OLD table machinery answered to - the save flow and the
       shared clearListFilters/refresh doors still call it. */
    categoriesTable: function () {
        LakenodePro.categories.loadList(1);
    },
    _page: 1,
    PAGE_SIZE: 25,
    _lastRows: [],
    _chrome: function () {
        LakenodePro.HideSideBarModal();
        $('.page_loader,#osk-container').hide();
        $('.nav-link-active,.tab-pane-active,.dropdown-item').removeClass('active');
        $('.vertical-menu li a').removeClass('active');
        $('#v-pills-inventory-tab,#view_categories_page').addClass('active');
        $('#v-pills-inventory').addClass('show active');
        $('.page-title-box,#categories').show();
        $('.dashboard_img_menu').hide();
        $('#image_sidebar_itemcatgory').show();
    },
    showDataTablePage: function () {
        LakenodePro.categories._chrome();
        LakenodePro.categories.loadList(1);
    },
    mountFilters: function (force) {
        if (!$('#categories_filter_panel').length) { return; }
        if (!force && $('#categories_filter_panel').data('mounted')) { return; }
        $('#categories_filter_panel').data('mounted', true);
        LakenodePro.listFilter.mount({
            key: 'categories',
            rows: '#categories_list_rows',
            onRefresh: function () { return LakenodePro.categories.loadList(); },
            container: '#categories_filter_panel',
            button: '#categories_filter_btn',
            searchPlaceholder: LakenodePro.i18n.t('lang_search_category_name', 'Search category name'),
            dateField: LakenodePro.i18n.t('lang_created_date', 'Created date'),
            searchFields: [
                { value: 'name', label: LakenodePro.i18n.t('lang_name_title', 'Name') }
            ],
            onChange: function () { LakenodePro.categories.loadList(1); }
        });
    },
    loadList: function (page) {
        LakenodePro.categories.mountFilters();
        var self = LakenodePro.categories;
        if (page) { self._page = page; }
        var filters = LakenodePro.listFilter.legacyFilters('categories', { dateKey: 'created_date' });
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        LakenodePro.listFilter.request('categories', {
            url: 'categories',
            data: {
                page: self._page,
                limit: self.PAGE_SIZE,
                filters: JSON.stringify(filters),
                // Send the active branch so the list matches the branch the
                // user has open (consistent with category create).
                branch_id: LakenodePro.local.get('branch_id_set')
            }
        }, function (response) {
            var data = (response && response.data) || {};
            var list = data.list || [];
            self._lastRows = list;
            if (!list.length) {
                var filtered = LakenodePro.listFilter.activeCount('categories') > 0;
                $('#categories_list_rows').html('<div class="text-center text-muted p-t-20 p-b-20">'
                    + (filtered ? LakenodePro.i18n.t('lang_no_categories_match_this_filter', 'No categories match this filter.') : LakenodePro.i18n.t('lang_no_categories_yet_press_new_to_add_the_fir', 'No categories yet - press New to add the first.')) + '</div>');
                $('#categories_list_paging').html('');
                return;
            }
            var currency = LakenodePro.local.get('currencySign');
            var html = '<div class="table-responsive"><table class="table table-borderless">'
                + '<thead><tr><th style="width:44px;"></th><th><lang class="lang_name_title">Name</lang></th>'
                + '<th class="text-right"><lang class="lang_itemdetail_title">Items</lang></th><th class="text-right"><lang class="lang_discount_title">Discount</lang></th>'
                + '<th class="cg-col-desc"><lang class="lang_description_title">Description</lang></th><th class="cg-col-created"><lang class="lang_added">Added</lang></th></tr></thead><tbody>';
            list.forEach(function (r) {
                /* The sale screen paints each category as its TILE - the list
                   shows the same identity instead of one grey stock icon per
                   row. A real photo wins; a tile color renders as its chip;
                   plain categories get a neutral initial. */
                var thumb;
                if (r.image && r.image !== 'category.svg') {
                    thumb = '<img loading="lazy" decoding="async" src="' + esc(r.image) + '" style="width:30px; height:30px; object-fit:cover; border-radius:5px;" alt="">';
                } else {
                    var shape = r.tile_shape === 'circle' ? 'border-radius:50%;' : 'border-radius:6px;';
                    var ground = r.tile_color || 'var(--theme-secondary-color, #8896ab)';
                    thumb = '<span style="display:inline-flex;width:30px;height:30px;' + shape
                        + 'background:' + esc(ground) + ';color:#fff;font-weight:700;font-size:12.5px;align-items:center;justify-content:center;">'
                        + esc(String(r.name || '?').trim().charAt(0).toUpperCase()) + '</span>';
                }
                var discount = (Number(r.discount_amount) > 0)
                    ? currency + ' ' + r.discount_amount
                    : (Number(r.discount_percentage) > 0 ? r.discount_percentage + ' %' : '-');
                var count = (r.items_count == null) ? '-'
                    : (Number(r.items_count) === 1 ? '1 item' : r.items_count + ' items');
                html += '<tr class="md-row categories-row highlight-select'
                    + (LakenodePro.listDoc.activeId('categories') === String(r._id) ? ' is-active' : '') + '" data-id="' + esc(r._id) + '" style="cursor:pointer;">'
                    + '<td>' + thumb + '</td>'
                    + '<td>' + esc(r.name) + '</td>'
                    + '<td class="text-right' + (Number(r.items_count) > 0 ? '' : ' q-muted') + '">' + esc(count) + '</td>'
                    + '<td class="text-right">' + esc(discount) + '</td>'
                    + '<td class="cg-col-desc q-muted">' + esc(r.description || '-') + '</td>'
                    + '<td class="cg-col-created q-muted">' + esc(r.created_date ? LakenodePro.convertDate(r.created_date) : '-') + '</td>'
                    + '</tr>';
            });
            html += '</tbody></table></div>';
            $('#categories_list_rows').html(html);
            LakenodePro.ACLForModule('category');
            self.renderPager(Number(data.total) || list.length);
        }, function () {
            $('#categories_list_rows').html('<div class="text-center text-muted p-t-20 p-b-20"><lang class="lang_could_not_load_categories_try_again">Could not load categories - try again.</lang></div>');
        });
    },
    renderPager: function (total) {
        var self = LakenodePro.categories;
        var p = self._page, size = self.PAGE_SIZE;
        var pages = Math.ceil(total / size) || 1;
        var label = total + ' ' + (total === 1 ? LakenodePro.i18n.t('lang_category', 'category') : LakenodePro.i18n.t('lang_categories', 'categories'));
        if (pages > 1) { label = 'Page ' + p + ' of ' + pages + ' · ' + label; }
        var btn = function (to, text, off, cls) {
            return '<button type="button" class="btn btn-sm ' + (cls || 'btn-secondary-rgba') + ' q-pg-btn"' + (off ? ' disabled' : '')
                + ' onclick="LakenodePro.categories.goPage(' + to + ');">' + text + '</button>';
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
        $('#categories_list_paging').html(html);
    },
    goPage: function (n) {
        if (!n || n < 1) { return; }
        LakenodePro.categories._page = n;
        LakenodePro.categories.loadList();
    },
    _csvSpec: function () {
        return {
            head: ['Name', 'Items', 'Discount amount', 'Discount %', 'Description', 'Added'],
            map: function (r) {
                return [r.name, r.items_count == null ? '' : r.items_count, r.discount_amount || 0,
                    r.discount_percentage || 0, r.description || '',
                    r.created_date ? LakenodePro.convertDate(r.created_date) : ''];
            }
        };
    },
    exportCsv: function () {
        var spec = LakenodePro.categories._csvSpec();
        LakenodePro.listExport.save(
            [spec.head].concat((LakenodePro.categories._lastRows || []).map(spec.map)), 'categories.csv');
    },
    /* Everything matching the CURRENT filter, paged through the same
       endpoint the list reads - never a shapeless full dump. */
    exportAllCsv: function () {
        var spec = LakenodePro.categories._csvSpec();
        LakenodePro.listExport.all({
            url: 'categories',
            params: function (page, limit) {
                return {
                    page: page, limit: limit,
                    filters: JSON.stringify(LakenodePro.listFilter.legacyFilters('categories', { dateKey: 'created_date' })),
                    branch_id: LakenodePro.local.get('branch_id_set')
                };
            },
            head: spec.head,
            map: spec.map,
            filename: 'categories.csv'
        });
    },
    /*This Categories Function Used To Add & Edit*/
    category: function () {
        var loader = $(".loader-category");
        $("<div class='loadingSpinner'></div>").appendTo(loader);
        var method = 'POST';
        var url = 'categories';
        if ($('#category_id').val() === '') {
            LakenodePro.action = 'add';
            if ($('#category_logo').val() === '') {
                $('#category_logo').val('category.svg');
            }
        } else {
            method = 'PUT';
            url += '/' + $('#category_id').val();
            LakenodePro.action = 'edit';
            if ($('#category_image').val() === 'category.svg') {
                $('#category_logo').val($('#get_category_image_value').val());
            } else {
                $('#category_logo').val($('#category_image').val());
            }
        }
        var categoryFormData = LakenodePro.getFormData($('.category_add'));
        // Send the currently selected branch so the category is saved against the
        // branch the user actually has open (same source the rest of the app uses).
        categoryFormData.branch_id = LakenodePro.local.get('branch_id_set');
        categoryFormData.apply_branches = $('#category_apply_options input:checked').map(function () { return this.value; }).get();
        if (!categoryFormData.apply_branches.length) categoryFormData.apply_branches = [categoryFormData.branch_id];
        var params = {
            method: method,
            url: url,
            data: JSON.stringify(categoryFormData)
        };
        LakenodePro.request(params, function (response) {

            if (response.type === 'success') {
                loader.find(".loadingSpinner:first").remove();
                if (response.data && response.data.branch_results) {
                    var conflicts = response.data.branch_results.filter(function (r) { return r.status === 'conflict'; });
                    if (conflicts.length) LakenodePro.alert('warning', 'Category saved locally, but ' + conflicts.length + ' branch updates need attention: ' + conflicts.map(function (r) { return r.message; }).join('; '));
                }
                $('#category_value_check').val('');
                $("#category_image_upload").attr('src', 'static/images/default/category.svg');
                $(".category_add").trigger('reset');
                $('#radio_category_discount_amount').prop('checked', 'checked');
                $('#category_discount_percentage').attr('disabled', 'disabled').addClass('bg-white').hide();
                $('#category_discount_amount').removeAttr('disabled', 'disabled').show();
                $("#category_logo").val('');
                $("#category_image_upload").html('');
                $('#category_image').val('');
                var hash = window.location.hash.slice(1);
                if (hash === '/items/categories/new') {
                    hasher.changed.active = false; //disable changed signal    
                    $(".infobar-settings-sidebar-overlay").css({"background": "transparent", "position": "initial"});
                    $("#infobar-settings-sidebar-category").removeClass("sidebarshow");
                    hasher.changed.active = true; //enable changed signal
                    hasher.replaceHash('items/new');
                } else if (hash === '/sales/categories/new') {
                    $('#category_name').val('');
                    LakenodePro.categories.setCatTileColor('');
                    LakenodePro.categories.setCatTileShape('');
                    hasher.replaceHash('sales/new');
                } else {
                    /* ONE reload, not two (saves patch): when this navigation
                       actually changes the hash, the route loads the table -
                       the direct call below is only for saves made while
                       already sitting on the list. */
                    var wasOnCategoryList = (hash === '/categories');
                    hasher.setHash('categories');
                }
                if (LakenodePro.action === 'add') {
                    if (wasOnCategoryList) {
                        LakenodePro.categories.categoriesTable('categories');
                    }
                    $('#show_last_created_category').show();
                    var path = '#/categories/' + response.data;
                    $('#last_created_category').attr('href', path);
                }
                if (LakenodePro.action === 'edit') {
                    if (wasOnCategoryList) {
                        LakenodePro.categories.categoriesTable('categories');
                    }
                    $(".infobar-settings-sidebar-overlay").css({"background": "transparent", "position": "initial"});
                    $("#infobar-settings-sidebar-category").removeClass("sidebarshow");
                }
                LakenodePro.items.loadSelectCategory();
                LakenodePro.alert(response.type, response.message);
                $(".infobar-settings-sidebar-overlay").css({"background": "transparent", "position": "initial"});
                $("#infobar-settings-sidebar-category").removeClass("sidebarshow");
            } else {
                LakenodePro.alert(response.type, response.message);
            }
        }, function (xhr) {
            var response = jQuery.parseJSON(xhr.responseText);
            LakenodePro.alert(response.type, response.message);
        });
        return false;
    },
    /*Display the category details*/
    viewCategory: function (id) {
        var loader = $(".loader-view-category");
        $("<div class='loadingSpinner'></div>").appendTo(loader);
        LakenodePro.get('categories/' + id, function (response) {
            if (response.type === 'success') {
                LakenodePro.record_id = id;
                LakenodePro.categories.viewCategoryData(response);
                loader.find(".loadingSpinner:first").remove();
            } else {
                LakenodePro.alert(response.type, response.message);
            }
        });
    },
    viewCategoryData: function (response) {
        $('#v-pills-inventory').addClass('show active');
        $(".infobar-settings-sidebar-overlay").css({"background": "rgba(0,0,0,0.4)", "position": "fixed"});
        $("#infobar-settings-sidebar-categories-details").addClass("sidebarview");
        $("#category-detail-tab").addClass("active");
        $("#category-sale-tab").removeClass("active");
        $("#category_detail").addClass("active show");
        $("#category_sale").removeClass("active show");
        var data = response.data;
        if (data.discount_amount > 0) {
            var currency = LakenodePro.local.get('currencySign');
            $('.category-discount-title').html(currency);
            $('.category-discount-value').html(data.discount_amount);
        } else if (data.discount_amount === 0 && data.discount_percentage === 0) {
            $('.category-discount-value').html('0');
        } else {
            $('.category-discount-title').html('%');
            $('.category-discount-value').html(data.discount_percentage);
        }
        var sign = $('.category-discount-title').html();
        if (sign === '%') {
            $('.discount_amountval').css("display", "none");
            $('.discount_percentageval').css("display", "block");
        } else {
            $('.discount_amountval').css("display", "block");
            $('.discount_percentageval').css("display", "none");
        }

        var image_path = (data.image !== "category.svg") ? data.image : 'static/images/default/' + data.image;
        $('#categoryimageview').attr('src', image_path);
        $.each(data, function (key, val) {
            if (val === '') {
                $('#category_view_' + key).html('');
            } else {
                $('#category_view_' + key).html(val);
            }
        });
        var updateCreateDate = LakenodePro.convertDate(data.created_date);
        $('#category_view_created_date').html(updateCreateDate);
        var updateUpdateDate = LakenodePro.convertDate(data.updated_date);
        $('#category_view_updated_date').html(updateUpdateDate);

    },

    clickImagePopup: function () {
        var imagepath = $('#categoryimageview').attr('src');
        $('#image_zoom_categoryview').attr('src', imagepath);
    },
    /*Edit category details*/
    editCategory: function (id) {
        $('#category_value_check').val('');
        var loader = $(".loader-category");
        $("<div class='loadingSpinner'></div>").appendTo(loader);
        $(".infobar-settings-sidebar-overlay").css({"background": "rgba(0,0,0,0.4)", "position": "fixed"});
        $("#infobar-settings-sidebar-category").addClass("sidebarshow");
        $('.category-image-label-title').html('<i class="feather icon-edit"></i>');
        var params = {
            url: 'categories/getCategoryDetails',
            data: {
                id: id
            }
        };
        LakenodePro.get(params, function (response) {
            if (response.type === 'success') {
                $('#categories_new').modal('show');
                data = response.data;
                LakenodePro.record_id = id;
                $('#category_id').val(LakenodePro.record_id);
                $('#category_name').val(data.name);
                $('#category_sort_order').val(data.sort_order || 0);
                LakenodePro.categories.setCatTileColor(data.tile_color || '');
                LakenodePro.categories.setCatTileShape(data.tile_shape || '');
                $('#category_discount_amount').val(data.discount_amount);
                $('#category_discount_percentage').val(data.discount_percentage);
                $('#category_description').val(data.description);
                    $('#category_title').text(LakenodePro.i18n.t('lang_action_edit', 'Edit'));
                    $('#category_button_title').text(LakenodePro.i18n.t('lang_updatebtn_title', 'Update'));
                $('.update-button').attr('disabled', 'disabled').removeClass('btn-outline-success');
                $('#category_image').val(data.image);
                $('#get_category_image_value').val(data.image);
                var image_path = (data.image !== "category.svg") ? data.image : 'static/images/default/' + data.image;
                $('#category_image_upload').attr('src', image_path);
                $('#addCategory').modal('show');
                loader.find(".loadingSpinner:first").remove();
                var radionbutton = $('#category_discount_amount').val();
                if (radionbutton > 0) {
                    $("#radio_category_discount_amount").prop('checked', 'checked');
                    $('#category_discount_percentage').attr('disabled', 'disabled').addClass('bg-white').hide();
                    $('#category_discount_amount').removeAttr('disabled', 'disabled').show();
                } else {
                    $("#radio_category_discount_percentage").prop('checked', 'checked');
                    $('#category_discount_amount').attr('disabled', 'disabled').addClass('bg-white').hide();
                    $('#category_discount_percentage').removeAttr('disabled', 'disabled').show();
                }
            } else {
                LakenodePro.alert(response.type, response.message);
            }
        }, function (xhr) {
            var response = jQuery.parseJSON(xhr.responseText);
            LakenodePro.alert(response.type, response.message);
        });
    },
    resetEditButton: function (id) {
        LakenodePro.categories.editCategory(id);
    },
    addCategoryButton: function () {
        var loader = $(".loader-category");
        loader.find(".loadingSpinner:first").remove();
            $('#category_title').text(LakenodePro.i18n.t('lang_new_title', 'Add'));
            $('#category_button_title').text(LakenodePro.i18n.t('lang_save_title', 'Save'));
        $('.category-image-label-title').html('<i class="feather icon-edit"></i>');
        $('.update-button').attr('disabled', 'disabled').removeClass('btn-outline-success');
        $('#get_category_image_value').val('category.svg');
        $('#category_id').val('');
        $('#categories_new .alert').remove();
        $('#category_value_check').val('');
        $('#show_last_created_category').hide();
        if (LakenodePro.local.get('setting-discount-amount') > 0) {
            $("#radio_category_discount_amount").prop('checked', 'checked');
            $('#category_discount_percentage').attr('disabled', 'disabled').addClass('bg-white').hide().val('0');
            $('#category_discount_amount').removeAttr('disabled', 'disabled').show().val(LakenodePro.local.get('setting-discount-amount'));
        } else {
            $("#radio_category_discount_percentage").prop('checked', 'checked');
            $('#category_discount_amount').attr('disabled', 'disabled').addClass('bg-white').hide().val('0.00');
            $('#category_discount_percentage').removeAttr('disabled', 'disabled').show().val(LakenodePro.local.get('setting-discount-percentage'));
        }
    },
    categoryImageFormSubmit: function () {
        var data = new FormData(document.getElementById("category_image_upload_form"));
        LakenodePro.requestImage('POST', "categories/uploadCategoryImage", data, false, function (response) {
            if (response.type === 'success') {
                var imgdata = response.data.replace(/\s/g, '');
                $("#category_logo").val(imgdata);
                $("#category_image_upload").html(response.data);
                $('#category_image').val(response.data);
                LakenodePro.categories.category();
            } else {
                LakenodePro.alert(response.type, response.message);
            }
        });
        return false;
    },

    removeCategoryImage: function () {
        var image_value = $('#get_category_image_value').val();
        var id = $('#category_id').val();
        var params = {
            url: 'categories/categoryImageDelete',
            data: JSON.stringify({data: image_value, id: id})
        };
        LakenodePro.delete(params, function (response) {
            if (response.type === 'success') {
                var image_path = 'static/images/default/category.svg';
                $('#category_image_upload').attr('src', image_path);
                $('#category_image,#get_category_image_value').val('category.svg');
                $('#category_value_check').val('');
            }
            LakenodePro.alert(response.type, response.message);
        }, function (xhr) {
            var response = jQuery.parseJSON(xhr.responseText);
            LakenodePro.alert(response.type, response.message);
        });
    },

    categoryClearForm: function () {
        $(".category_add")[0].reset();
        $("#category_image_upload_form").validate().resetForm();
        $('.error_category').css('display', 'none');
        $("#category_image_upload_form").find('.has-error').removeClass("haserror");
        $('#category_image_upload').attr('src', 'static/images/default/category.svg');
        $('#category_description').html('');
    },
    validForm: function () {

        // validate signup form on keyup and submit
        $(".category_add").validate({
            errorClass: 'error error_category',
            highlight: function (element, errorClass) {
                $(element).css("border-color", "#f9616d");
            },
            unhighlight: function (element, errorClass) {
                $(element).css("border-color", "#eae8e8");
            },
            rules: {
                name: {
                    required: true,
                    cname: true,
                    minlength: 3,
                    maxlength: 50
                },
                description: {
                    minlength: 3,
                    maxlength: 500
                },
                discount_amount: {
                    minlength: 1,
                    maxlength: 10
                },
                discount_percentage: {
                    minlength: 1,
                    maxlength: 4
                }
            },
            messages: {
                name: {
                    required: "Enter the category name",
                    minlength: "Category Name must consist of at least 3 Characters",
                    maxlength: "Category name should not be more than 250 characters"
                },
                description: {
                    minlength: "Category description must be at least 3 characters",
                    maxlength: "Description is too long."
                },
                discount_amount: {
                    minlength: "Discount amount must be at least 1 digit",
                    maxlength: "Discount amount should not be more than 10 digits"
                },
                discount_percentage: {
                    minlength: "Discount percentage must be at least 1 digit",
                    maxlength: "Discount percentage should not be more than 4 digits"
                }
            }
        });
        $(".category_add").submit(function (event) {
            event.preventDefault();
            if ($('.category_add').valid()) {            // checks form for validity
                if ($('#category_value_check').val() !== '') {
                    LakenodePro.categories.categoryImageFormSubmit();
                } else {
                    $('#category_logo').val('category.svg');
                    LakenodePro.categories.category();
                }
            }
        });
    }
};

LakenodePro.categorydetails = {

    categorydetailsTable: function (type) {
        LakenodePro.appendReportTableBody('customerdetails', '#view_categorydetails');
        var loader = $(".loader-categoryactivity");
        $("<div class='loadingSpinner'></div>").appendTo(loader);
        var table = $('#view_categorydetails');
        if ($('a#view_categories_page').hasClass('active')) {
            var branch = [];
            branch.push(LakenodePro.local.get("branch_id_set"));
        } else {
            var branch = $("#category_branch_value").val()
        }
        if (type === 'categoryreportexport') {
            var per_page = table.data('total');
        } else {
            var current_page = table.data('current_page');
            var per_page = $('#view_categorydetails_per_page').val();
        }
        let category_id = currentHash.replace("categories/", "");
        var data = {
            page: current_page,
            limit: per_page,
            category_id: category_id,
            branch: branch
        };
        var params = {
            url: 'sales/categorySaleDetails',
            data: data
        };
        LakenodePro.get(params, function (response) {
            if (response.type === 'success') {
                if (type !== 'categoryreportexport') {
                    table.data('total', response.data.table.data.total);
                    table.data('total_pages', response.data.table.data.total_pages);
                    table.data('current_page', response.data.table.data.current_page);
                    table.data('per_page', response.data.table.data.per_page);
                    LakenodePro.paging(response.data.table.data.total_pages, response.data.table.data.current_page);
                    table.children('tbody').text('');
                    $('#view_categorydetails_total,.item_details_noofsale').text(response.data.table.data.total);
                    var row_total = (table.data('current_page') - 1) * table.data('per_page') + 1;
                    $('#view_categorydetails_page_total').text(row_total);
                    var page_totals = (table.data('current_page') - 1) * table.data('per_page');
                    $('#view_categorydetails_page_perpage_total').text(page_totals + response.data.table.data.list.length);
                    var currency = LakenodePro.local.get('currencySign');
                    var rowTotal = response.data.table.data.total;
                    if (rowTotal === 0) {
                        $('.categoryactivity_content').hide();
                        $('#categoryactivity_img_hide').show();

                    } else {
                        $('#categoryactivity_img_hide').hide();
                        $('.categoryactivity_content').show();
                    }
                    var process_class = "badge badge-success-inverse";
                    var saleTotalValue = 0;
                    var returnTotalValue = 0;
                    for (let i = 0; i < response.data.table.data.list.length; i++) {
                        let row = response.data.table.data.list[i];
                        saleTotalValue += Number(row.items_total) || 0;
                        returnTotalValue += Number(row.items_return_total) || 0;
                        if (!row.sale_process || row.sale_process == 'Add' || row.sale_process == 'Edit') {
                            process_class = "badge badge-success-inverse";
                        } else if (row.sale_process == 'PartialReturn') {
                            process_class = "badge badge-secondary-inverse";
                        } else {
                            process_class = "badge badge-danger-inverse";
                        }
                        let salesQty = 0;
                        $(row.items).each(function (key, val) {
                            salesQty += val.item_quantity;
                        });
                        let returnQty = 0;
                        $(row.items_return).each(function (key, val) {
                            $(val.returnArray.returnValue).each(function (key, val) {
                                returnQty += val.item_quantity;
                            });
                        });

                        let row_no = (table.data('current_page') - 1) * table.data('per_page') + i + 1;
                        let updateDate = LakenodePro.convertDate(row.string_date);
                        let trow = '<tr> <td scope="row" data-label="#">' + row_no + '</td> <td data-label="Sale">' + row.sales_id + '</td> <td class="export-date" data-label="Date">' + updateDate + '</td> <td class="text-center" data-label="Process"><span class="' + process_class + '">' + (row.sale_process || 'Add') + '</span></td> <td class="text-center text-danger" data-label="Return qty">' + returnQty + '</td> <td class="text-right text-danger" data-label="Return total">' + (/^[A-Z]{3}$/.test(row.currencyCode || '') ? row.currencyCode : currency) + '&nbsp;' + (Number(row.items_return_total) || 0).toFixed(Number.isInteger(row.currencyDigits) && row.currencyDigits >= 0 && row.currencyDigits <= 4 ? row.currencyDigits : 2) + '</td><td class="text-center text-success" data-label="Qty">' + salesQty + '</td><td class="text-right text-success" data-label="Total">' + (/^[A-Z]{3}$/.test(row.currencyCode || '') ? row.currencyCode : currency) + '&nbsp;' + (Number(row.items_total) || 0).toFixed(Number.isInteger(row.currencyDigits) && row.currencyDigits >= 0 && row.currencyDigits <= 4 ? row.currencyDigits : 2) + '</td></tr>';
                        $('#view_categorydetails').children('tbody').append(trow);
                    }
                    let total = 0;
                    $('.category_details_totalsale').html('0');
                    if (response.data.sale.length !== 0) {
                        total = response.data.sale[0];
                        $('.category_details_totalsale').html(total);
                    }

                    let totalreturn = 0;
                    $('.category_details_totalreturn').html('0');
                    if (response.data.return.length !== 0) {
                        totalreturn = response.data.return[0];
                        $('.category_details_totalreturn').html(totalreturn);
                    }

                    // Prefer the server's category-revenue total (sum of this
                    // category's item line totals). The old fallback summed each
                    // sale's whole-bill total over the loaded page, counting
                    // items from other categories and changing as you paged.
                    var catSaleValue =
                        response.data.sale_amount !== undefined && response.data.sale_amount !== null
                            ? Number(response.data.sale_amount)
                            : saleTotalValue;
                    var catReturnValue =
                        response.data.return_amount !== undefined && response.data.return_amount !== null
                            ? Number(response.data.return_amount)
                            : returnTotalValue;
                    $('.category_details_saletotalvalue').html(catSaleValue.toFixed(2));
                    $('.category_details_returntotalvalue').html(catReturnValue.toFixed(2));
                    // Complete totals grouped by saved bill currency.
                    if (Array.isArray(response.data.currency_totals)) {
                        const formatTotals = field => response.data.currency_totals.map(group => {
                            const label = /^[A-Z]{3}$/.test(group.currencyCode || '') ? group.currencyCode : currency;
                            const digits = Number.isInteger(group.currencyDigits) && group.currencyDigits >= 0 && group.currencyDigits <= 4 ? group.currencyDigits : 2;
                            return label + ' ' + (Number(group[field]) || 0).toFixed(digits);
                        }).join(' · ') || currency + ' 0.00';
                        $('.category_details_saletotalvalue').text(formatTotals('total'));
                        $('.category_details_returntotalvalue').text(formatTotals('return_total'));
                    }
                    $('.category_details_saletotalvalue, .category_details_returntotalvalue')
                        .siblings('.display-currency').toggle(!Array.isArray(response.data.currency_totals));

                } else {
                    var categorysalesreport = [];
                    data = response.data.table.data.list;
                    $(data).each(function (key, val) {
                        let salesQty = 0;
                        $(val.items).each(function (key, val) {
                            salesQty += val.item_quantity;
                        });
                        let returnQty = 0;
                        $(val.items_return).each(function (key, val) {
                            $(val.returnArray.returnValue).each(function (key, val) {
                                returnQty += val.item_quantity;
                            });
                        });
                        let date = LakenodePro.convertDate(val.string_date);
                        let process = val.sale_process || 'Add';
                        let saleId = val.sales_id;
                        let returnTotal = val.items_return_total;
                        let saleTotal = val.items_total;
                        categorysalesreport.push({SalesId: saleId, Date: date, Process: process, NoOfReturn: returnQty, ReturnAmount: returnTotal, NoOfSale: salesQty, SaleAmount: saleTotal, Currency: /^[A-Z]{3}$/.test(val.currencyCode || '') ? val.currencyCode : (LakenodePro.local.get('currencySign') || '')});
                    });
                    LakenodePro.JSONToCSVConvertor(categorysalesreport, 'category-sales-reports', true);
                    LakenodePro.categorydetails.categorydetailsTable();
                }

            }
            loader.find(".loadingSpinner:first").remove();
        }, function (xhr) {
            var response = jQuery.parseJSON(xhr.responseText);
            LakenodePro.alert(response.type, response.message);
        });
    },
    categorydetailsreportexport: function (index) {
        var type = $(index).data('id');
        LakenodePro.categorydetails.categorydetailsTable(type);
    }
};

$(function () {
    $('#category_discount_percentage').attr('disabled', 'disabled').addClass('bg-white').val('0').hide();
    $("#radio_category_discount_amount, #radio_category_discount_percentage").change(function () {
        if ($("#radio_category_discount_amount").is(":checked")) {
            $('#category_discount_percentage').attr('disabled', 'disabled').addClass('bg-white').val('0').hide();
            $('#category_discount_amount').removeAttr('disabled', 'disabled').show().focus().select();
        } else {
            $('#category_discount_amount').attr('disabled', 'disabled').addClass('bg-white').val('0').hide();
            $('#category_discount_percentage').removeAttr('disabled', 'disabled').show().focus().select();
        }
    });
});

$('#upload_file_category').change(function () {
    $('#category_value_check').val(this.files[0].name);
});
$("#categories_new").on('shown.bs.modal', function () {
    $(this).find('#category_name').focus();
});
$('.categoryimageview').click(function () {
    $('#category_img_popup').modal('show');
});
$("#categorySubmitForm").one('click', function () {
    LakenodePro.categories.validForm();
});
/*end*/


/* Standard list wiring: Filter button, row click into the details
   slide-over, row action buttons that must not also open the row. */
$(document).on('click', '#categories_filter_btn', function () {
    LakenodePro.categories.mountFilters(true);
    LakenodePro.listFilter.toggle('categories');
});
$(document).on('click', '#categories_list_rows tr.categories-row', function () {
    LakenodePro.categories.openDoc($(this).data('id'));
});

$(document).on('click', '#category_tile_swatches .tile-swatch', function () {
    LakenodePro.categories.setCatTileColor($(this).data('color') || '');
});
$(document).on('click', '#category_tile_shapes .tile-shape', function () {
    var shape = $(this).data('shape') || '';
    if (($('#category_tile_shape').val() || '') === shape) { shape = ''; }
    LakenodePro.categories.setCatTileShape(shape);
});

$(document).on('shown.bs.modal', '#categories_new', function () {
    var captured = LakenodePro.local.get('branch_id_set');
    $('#category_apply_picker').prop('hidden', true).prop('open', false);
    $('#category_apply_options').empty();
    LakenodePro.get('categories/sharing-options', function (r) {
        if (r.type !== 'success' || captured !== LakenodePro.local.get('branch_id_set')) return;
        var data = r.data;
        if (data.localOnly || data.branches.length < 2) return;
        $('#category_apply_picker').prop('hidden', false);
        data.branches.forEach(function (b) {
            $('<label class="d-block">').append($('<input type="checkbox" class="mr-2">').val(b.id).prop('checked', b.id === captured), document.createTextNode(b.name)).appendTo('#category_apply_options');
        });
    });
});
