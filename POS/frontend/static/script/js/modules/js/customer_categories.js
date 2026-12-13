LakenodePro.customercategory = {
    categoryAction: 'add',
    showAdd: function () {
        LakenodePro.HideSideBarModal();
        $(".infobar-settings-sidebar-overlay").css({"background": "transparent", "position": "initial"});
        $(".infobar-settings-sidebar").removeClass("sidebarshow");
        $('.nav-link-active,.tab-pane-active,.dropdown-item').removeClass('active');
        $(".vertical-menu li a").removeClass("active");
        $(".vertical-layout").removeClass("toggle-menu");
        $('#v-pills-customer-tab,.customer_new_shortcut').addClass('active');
        $('#v-pills-customer').addClass('show active');
        $('#page_customercategory').addClass('active');
        LakenodePro.showAddModal('customercategory');
        LakenodePro.customercategory.addCategoryButton();
        $('#customercategory_reset').show();
        $('.customercategory_edit_reset').hide();
        $('.add_new_tooltip').tooltip("hide");
        if (LakenodePro.customercategory.categoryAction === 'edit') {
            LakenodePro.customercategory.categoryClearForm();
        }
        LakenodePro.customercategory.categoryAction = 'add';
    },
    showEdit: function (id) {
        var loader = $(".loader-customercategory");
        loader.find(".loadingSpinner:first").remove();
        LakenodePro.showEditModal('customercategory');
        LakenodePro.customercategory.editCategory(id);
        $('#v-pills-inventory').addClass('show active');
        $('#category_discount').show();
        $('#customercategory_reset').hide();
        $('.customercategory_edit_reset').show();
        $('.customercategory_edit_reset').attr("id", id);
        LakenodePro.customercategory.categoryAction = 'edit';
    },
    showDelete: function (id) {
        LakenodePro.deleteTableRowData(id, 'customerCategory');
    },
    /* Deep link #/customercategory/<id>: the list with that category
       open in the right pane. Recognises its own setHash echo. */
    showDetails: function (id) {
        if (LakenodePro.listDoc.activeId('customercategory') === String(id)
            && $('#customercategory_detail_card').is(':visible')) { return; }
        LakenodePro.customercategory._chrome();
        LakenodePro.customercategory.loadList(1);
        LakenodePro.customercategory.openDoc(id);
    },
    openDoc: function (id) {
        var self = LakenodePro.customercategory;
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        var actions = '<button type="button" class="btn btn-sm btn-light" data-module="customer" data-access="write" data-toggle="tooltip" title="Edit this category" data-t-title="lang_edit_this_category" aria-label="Edit" data-t-aria-label="lang_edit_title"'
            + ' onclick="hasher.setHash(\'customercategory/' + esc(id) + '/edit\');"><i class="feather icon-edit-2"></i></button>'
            + '<button type="button" class="btn btn-sm btn-light" data-module="customer" data-access="delete" data-toggle="tooltip" title="Delete this category" data-t-title="lang_delete_this_category" aria-label="Delete" data-t-aria-label="lang_delete"'
            + ' onclick="LakenodePro.listDoc.close(\'customercategory\'); hasher.setHash(\'customercategory/' + esc(id) + '/delete\');"><i class="feather icon-trash-2"></i></button>';
        var r = (self._lastRows || []).filter(function (x) { return String(x._id) === String(id); })[0];
        if (r) {
            LakenodePro.listDoc.open({ key: 'customercategory', id: id, title: r.name, actions: actions, body: self._docBody(r) });
            LakenodePro.ACLForModule('customer');
            self.loadActivity(id);
            return;
        }
        LakenodePro.listDoc.open({ key: 'customercategory', id: id, title: LakenodePro.i18n.t('lang_customer_category', 'Customer category'), actions: actions });
        LakenodePro.ACLForModule('customer');
        LakenodePro.get('customerCategory/' + id, function (response) {
            var d = response && response.data;
            if (response.type !== 'success' || !d) {
                LakenodePro.listDoc.body('customercategory', '<div class="text-danger p-3"><lang class="lang_could_not_open_this_category">Could not open this category.</lang></div>');
                return;
            }
            d._id = d._id || id;
            LakenodePro.listDoc.title('customercategory', d.name || 'Customer category');
            LakenodePro.listDoc.body('customercategory', self._docBody(d));
            self.loadActivity(id);
        }, function () {
            LakenodePro.listDoc.body('customercategory', '<div class="text-danger p-3"><lang class="lang_could_not_open_this_category">Could not open this category.</lang></div>');
        });
    },
    _docBody: function (r) {
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        return '<div class="s-doc-stats" id="cc_doc_stats"></div>'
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
            + '<div id="cc_doc_sales" class="q-muted" style="font-size:13px;"><lang class="lang_loading_4">Loading ...</lang></div>';
    },
    /* The customer category's sales, IN the pane - the slide-over is the
       recycle bin's door now, never the list's. */
    loadActivity: function (id) {
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        var cur = LakenodePro.local.get('currencySign');
        LakenodePro.get({
            url: 'sales/customerCategorySaleDetails',
            data: { page: 1, limit: 5, category_id: id, branch: [LakenodePro.local.get('branch_id_set')] }
        }, function (response) {
            var t = response && response.data && response.data.table && response.data.table.data;
            var list = (t && t.list) || [];
            var total = (t && Number(t.total)) || 0;
            if (!list.length) {
                $('#cc_doc_sales').html(LakenodePro.i18n.t('lang_no_sales_from_this_category_yet', 'No sales from this category yet.'));
                return;
            }
            var pageValue = 0;
            var rows = list.map(function (r) {
                pageValue += Number(r.items_total) || 0;
                var saleId = r._id && r._id.$oid ? r._id.$oid : r._id;
                return '<tr class="cc-doc-sale-row" data-id="' + esc(saleId) + '" style="cursor:pointer;">'
                    + '<td>' + esc(r.sales_id) + '</td>'
                    + '<td class="q-muted">' + esc(r.string_date ? LakenodePro.convertDate(r.string_date) : '') + '</td>'
                    + '<td>' + esc(r.sale_process || 'Add') + '</td>'
                    + '<td class="text-right">' + cur + '&nbsp;' + (Number(r.items_total) || 0).toFixed(2) + '</td>'
                    + '</tr>';
            }).join('');
            $('#cc_doc_stats').append(
                '<div class="s-stat"><div class="s-stat-value">' + total + '</div>'
                + '<div class="s-stat-label">' + (total === 1 ? LakenodePro.i18n.t('lang_newsale_title', 'Sale') : LakenodePro.i18n.t('lang_rgrp_sales', 'Sales')) + '</div></div>'
                + '<div class="s-stat"><div class="s-stat-value">' + cur + '&nbsp;' + pageValue.toFixed(2) + '</div>'
                + '<div class="s-stat-label">Sold' + (total > list.length ? ' (last ' + list.length + ')' : '') + '</div></div>');
            $('#cc_doc_sales').removeClass('q-muted').html(
                '<table class="q-items s-doc-purchases-table"><thead><tr>'
                + '<th><lang class="lang_bill">Bill #</lang></th><th><lang class="lang_date_title">Date</lang></th><th><lang class="lang_process_title">Process</lang></th><th class="text-right"><lang class="lang_total_title">Total</lang></th>'
                + '</tr></thead><tbody>' + rows + '</tbody></table>');
        }, function () {
            $('#cc_doc_sales').html(LakenodePro.i18n.t('lang_sales_history_unavailable', 'Sales history unavailable.'));
        });
    },
    /* The name the OLD table machinery answered to - the save flow and the
       shared clearListFilters/refresh doors still call it. */
    customercategoryTable: function () {
        LakenodePro.customercategory.loadList(1);
    },
    _page: 1,
    PAGE_SIZE: 25,
    _lastRows: [],
    _chrome: function () {
        LakenodePro.HideSideBarModal();
        $('.page_loader,#osk-container').hide();
        $('.nav-link-active,.tab-pane-active,.dropdown-item').removeClass('active');
        $('.vertical-menu li a').removeClass('active');
        $('#v-pills-customer-tab,#page_customercategory').addClass('active');
        $('#v-pills-customer').addClass('show active');
        $('.page-title-box,#customercategory').show();
        $('.dashboard_img_menu').hide();
    },
    showDataTablePage: function () {
        LakenodePro.customercategory._chrome();
        LakenodePro.customercategory.loadList(1);
    },
    mountFilters: function (force) {
        if (!$('#customercategory_filter_panel').length) { return; }
        if (!force && $('#customercategory_filter_panel').data('mounted')) { return; }
        $('#customercategory_filter_panel').data('mounted', true);
        LakenodePro.listFilter.mount({
            key: 'customercategory',
            rows: '#customercategory_list_rows',
            onRefresh: function () { return LakenodePro.customercategory.loadList(); },
            container: '#customercategory_filter_panel',
            showTotal: true,
            button: '#customercategory_filter_btn',
            dateField: LakenodePro.i18n.t('lang_created_date', 'Created date'),
            searchPlaceholder: LakenodePro.i18n.t('lang_search_category_name', 'Search category name'),
            searchFields: [
                { value: 'all', label: LakenodePro.i18n.t('lang_all_fields', 'All fields') },
                { value: 'name', label: LakenodePro.i18n.t('lang_name_title', 'Name') },
                { value: 'description', label: LakenodePro.i18n.t('lang_description_title', 'Description') }
            ],
            onChange: function () { LakenodePro.customercategory.loadList(1); }
        });
    },
    loadList: function (page) {
        LakenodePro.customercategory.mountFilters();
        var self = LakenodePro.customercategory;
        if (page) { self._page = page; }
        var filters = LakenodePro.listFilter.legacyFilters('customercategory', { dateKey:'created_date' });
        var esc = function (t) { return $('<span>').text(t == null ? '' : t).html(); };
        LakenodePro.listFilter.request('customercategory', {
            url: 'customerCategory',
            data: { page: self._page, limit: self.PAGE_SIZE, filters: JSON.stringify(filters) }
        }, function (response) {
            var data = (response && response.data) || {};
            var list = data.list || [];
            self._lastRows = list;
            $('#customercategory_filter_panel .lf-result-total strong').text(Number(data.total) || list.length);
            if (!list.length) {
                var filtered = LakenodePro.listFilter.activeCount('customercategory') > 0;
                $('#customercategory_list_rows').html('<div class="text-center text-muted p-t-20 p-b-20">'
                    + (filtered ? LakenodePro.i18n.t('lang_no_customer_categories_match_this_filter', 'No customer categories match this filter.') : LakenodePro.i18n.t('lang_no_customer_categories_yet_press_new_to_ad', 'No customer categories yet - press New to add the first.')) + '</div>');
                $('#customercategory_list_paging').html('');
                return;
            }
            var html = '<div class="table-responsive"><table class="table table-borderless">'
                + '<thead><tr><th><lang class="lang_name_title">Name</lang></th><th class="cc-col-desc"><lang class="lang_description_title">Description</lang></th></tr></thead><tbody>';
            list.forEach(function (r) {
                html += '<tr class="md-row customercategory-row highlight-select'
                    + (LakenodePro.listDoc.activeId('customercategory') === String(r._id) ? ' is-active' : '') + '" data-id="' + esc(r._id) + '" style="cursor:pointer;">'
                    + '<td>' + esc(r.name) + '</td>'
                    + '<td class="cc-col-desc q-muted">' + esc(r.description || '-') + '</td>'
                    + '</tr>';
            });
            html += '</tbody></table></div>';
            $('#customercategory_list_rows').html(html);
            LakenodePro.ACLForModule('customer');
            self.renderPager(Number(data.total) || list.length);
        }, function () {
            $('#customercategory_filter_panel .lf-result-total strong').empty();
            $('#customercategory_list_rows').html('<div class="text-center text-muted p-t-20 p-b-20"><lang class="lang_could_not_load_customer_categories_try_aga">Could not load customer categories - try again.</lang></div>');
        });
    },
    renderPager: function (total) {
        var self = LakenodePro.customercategory;
        var p = self._page, size = self.PAGE_SIZE;
        var pages = Math.ceil(total / size) || 1;
        var btn = function (to, text, off, cls) {
            return '<button type="button" class="btn btn-sm ' + (cls || 'btn-secondary-rgba') + ' q-pg-btn"' + (off ? ' disabled' : '')
                + ' onclick="LakenodePro.customercategory.goPage(' + to + ');">' + text + '</button>';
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
        if (pages > 1) html += '<span class="q-pg-count">Page ' + p + ' of ' + pages + '</span>';
        if (pages > 1) { html += btn(p + 1, '&raquo;', p >= pages); }
        $('#customercategory_list_paging').html(html);
    },
    goPage: function (n) {
        if (!n || n < 1) { return; }
        LakenodePro.customercategory._page = n;
        LakenodePro.customercategory.loadList();
    },
    _csvSpec: function () {
        return {
            head: ['Name', 'Description', 'Added'],
            map: function (r) {
                return [r.name, r.description || '',
                    r.created_date ? LakenodePro.convertDate(r.created_date) : ''];
            }
        };
    },
    exportCsv: function () {
        var spec = LakenodePro.customercategory._csvSpec();
        LakenodePro.listExport.save(
            [spec.head].concat((LakenodePro.customercategory._lastRows || []).map(spec.map)), 'customer-categories.csv');
    },
    /* Everything matching the CURRENT filter, paged through the same
       endpoint the list reads - never a shapeless full dump. */
    exportAllCsv: function () {
        var spec = LakenodePro.customercategory._csvSpec();
        LakenodePro.listExport.all({
            url: 'customerCategory',
            params: function (page, limit) {
                return {
                    page: page, limit: limit,
                    filters: JSON.stringify(LakenodePro.listFilter.legacyFilters('customercategory', { dateKey:'created_date' }))
                };
            },
            head: spec.head,
            map: spec.map,
            filename: 'customer-categories.csv'
        });
    },
    /*This Categories Function Used To Add & Edit*/
    category: function () {
        var loader = $(".loader-customercategory");
        $("<div class='loadingSpinner'></div>").appendTo(loader);
        var method = 'POST';
        var url = 'customerCategory';
        if ($('#customercategory_id').val() === '') {
            LakenodePro.action = 'add';
        } else {
            method = 'PUT';
            url += '/' + $('#customercategory_id').val();
            LakenodePro.action = 'edit';
        }
        var params = {
            method: method,
            url: url,
            data: JSON.stringify(LakenodePro.getFormData($('.customercategory_add')))
        };
        LakenodePro.request(params, function (response) {

            if (response.type === 'success') {
                loader.find(".loadingSpinner:first").remove();
                $(".customercategory_add").trigger('reset');
                if (LakenodePro.action === 'add') {
                    LakenodePro.customercategory.customercategoryTable('customercategory');
                    $('#show_last_created_customercategory').show();
                    var path = '#/customercategory/' + response.data;
                    $('#last_created_customercategory').attr('href', path);
                }
                if (LakenodePro.action === 'edit') {
                    $(".infobar-settings-sidebar-overlay").css({"background": "transparent", "position": "initial"});
                    $("#infobar-settings-sidebar-customercategory").removeClass("sidebarshow");
                    hasher.setHash('customercategory');
                }                        
                LakenodePro.customercategory.loadSelectCustomereCategory();
                LakenodePro.alert(response.type, response.message);        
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
        LakenodePro.get('customerCategory/' + id, function (response) {
            if (response.type === 'success') {
                LakenodePro.record_id = id;
                LakenodePro.customercategory.viewCategoryData(response);
                loader.find(".loadingSpinner:first").remove();
            } else {
                LakenodePro.alert(response.type, response.message);
            }
        });
    },
    viewCategoryData: function (response) {
        $('#v-pills-inventory').addClass('show active');
        $(".infobar-settings-sidebar-overlay").css({"background": "rgba(0,0,0,0.4)", "position": "fixed"});
        $("#infobar-settings-sidebar-customercategory-details").addClass("sidebarview");
        $("#customercategory-detail-tab").addClass("active");
        $("#customercategory-sale-tab").removeClass("active");
        $("#customercategory_detail").addClass("active show");
        $("#customercategory_sale").removeClass("active show");
        var data = response.data;
        $.each(data, function (key, val) {
            if (val === '') {
                $('#customercategory_view_' + key).html('');
            } else {
                $('#customercategory_view_' + key).html(val);
            }
        });
        var updateCreateDate = LakenodePro.convertDate(data.created_date);
        $('#customercategory_view_created_date').html(updateCreateDate);
        var updateUpdateDate = LakenodePro.convertDate(data.updated_date);
        $('#customercategory_view_updated_date').html(updateUpdateDate);
    },
    /*Edit category details*/
    editCategory: function (id) {
        $('#category_value_check').val('');
        var loader = $(".loader-customercategory");
        $("<div class='loadingSpinner'></div>").appendTo(loader);
        $(".infobar-settings-sidebar-overlay").css({"background": "rgba(0,0,0,0.4)", "position": "fixed"});
        $("#infobar-settings-sidebar-customercategory").addClass("sidebarshow");
        var params = {
            url: 'customerCategory/getCategoryDetails',
            data: {
                id: id
            }
        };
        LakenodePro.get(params, function (response) {
            if (response.type === 'success') {
                $('#customercategory_new').modal('show');
                data = response.data;
                LakenodePro.record_id = id;
                $('#customercategory_id').val(LakenodePro.record_id);
                $('#customercategory_name').val(data.name);
                $('#customercategory_description').val(data.description);
                    $('#customercategory_title').text(LakenodePro.i18n.t('lang_action_edit', 'Edit'));
                    $('#customercategory_button_title').text(LakenodePro.i18n.t('lang_updatebtn_title', 'Update'));
                $('.update-button').attr('disabled', 'disabled').removeClass('btn-outline-success');
                loader.find(".loadingSpinner:first").remove();
            } else {
                LakenodePro.alert(response.type, response.message);
            }
        }, function (xhr) {
            var response = jQuery.parseJSON(xhr.responseText);
            LakenodePro.alert(response.type, response.message);
        });
    },
    resetEditButton: function (id) {
        LakenodePro.customercategory.editCategory(id);
    },
    addCategoryButton: function () {
        var loader = $(".loader-customercategory");
        loader.find(".loadingSpinner:first").remove();
            $('#customercategory_title').text(LakenodePro.i18n.t('lang_new_title', 'Add'));
            $('#customercategory_button_title').text(LakenodePro.i18n.t('lang_save_title', 'Save'));
        $('.update-button').attr('disabled', 'disabled').removeClass('btn-outline-success');
        $('#customercategory_id').val('');
        $('#customercategory_new .alert').remove();
        $('#show_last_created_customercategory').hide();
    },
    categoryClearForm: function () {
        $(".customercategory_add")[0].reset();
        $('.error_category').css('display', 'none');
        $('#customercategory_description').html('');
    },
    validForm: function () {

        // validate signup form on keyup and submit
        $(".customercategory_add").validate({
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
                }
            }
        });
        $(".customercategory_add").submit(function (event) {
            event.preventDefault();
            if ($('.customercategory_add').valid()) {            // checks form for validity
                LakenodePro.customercategory.category();
            }
        });
    },
    loadSelectCustomereCategory: function () {

        var categorySelect = $('.customer_category');
        var params = {
            url: 'customerCategory/getCustomerCategoryAjaxList',
            data: 'query='
        };
        LakenodePro.get(params, function (response) {
            categorySelect.empty();
            suggestions: $.map(response.suggestions, function (dataItem) {
                var option;
                option += '<option value="' + dataItem.id + '" data-category-name="' + dataItem.name + '" data-category-id="' + dataItem.id + '" data-item-discountamount="' + dataItem.discount_amount + '" data-item-discountpercentage="' + dataItem.discount_percentage + '">' + dataItem.name + ' </option>';
                categorySelect.append(option).select2();
            });
            $(".customer_category").val(1).trigger('change.select2');
            $(".customer_category").select2({
                placeholder: "Choose a customer category"
            });
            if (response.suggestions.length > 0) {
                var lastCategory = response.suggestions[response.suggestions.length - 1];
                categorySelect.val(lastCategory.id).trigger('change.select2');
                $('.error_item').css('display', 'none');
            }
        }, function (xhr) {
            var response = jQuery.parseJSON(xhr.responseText);
            LakenodePro.alert(response.type, response.message);
        });
    }
};
/* Standard list wiring: Filter button, row click into the details
   slide-over, row action buttons that must not also open the row. */
$(document).on('click', '#customercategory_filter_btn', function () {
    LakenodePro.customercategory.mountFilters(true);
    LakenodePro.listFilter.toggle('customercategory');
});
$(document).on('click', '#customercategory_list_rows tr.customercategory-row', function () {
    LakenodePro.customercategory.openDoc($(this).data('id'));
});

$("#customercategorySubmitForm").one('click', function () {
    LakenodePro.customercategory.validForm();
});

$("#customercategory_new").on('shown.bs.modal', function () {
    $(this).find('#customercategory_name').focus();
});
$(document).ready(function () {
    LakenodePro.customercategory.loadSelectCustomereCategory();
});

LakenodePro.customercategorydetails = {

    customercategorydetailsTable: function (type) {
        LakenodePro.appendReportTableBody('customerdetails', '#view_customercategorydetails');
        var loader = $(".loader-customercategoryactivity");
        $("<div class='loadingSpinner'></div>").appendTo(loader);
        var table = $('#view_customercategorydetails');
        if ($('a#page_customercategory').hasClass('active')) {
            var branch = [];
            branch.push(LakenodePro.local.get("branch_id_set"));
        } else {
            var branch = $("#customer_branch_value").val()
        }
        if (type === 'customercategoryreportexport') {
            var per_page = table.data('total');
        } else {
            var current_page = table.data('current_page');
            var per_page = $('#view_customercategorydetails_per_page').val();
        }
        let category_id = currentHash.split('/');
        var data = {
            page: current_page,
            limit: per_page,
            category_id: category_id[1],
            branch: branch
        };
        var params = {
            url: 'sales/customerCategorySaleDetails',
            data: data
        };
        LakenodePro.get(params, function (response) {
            if (response.type === 'success') {
                if (type !== 'customercategoryreportexport') {
                    table.data('total', response.data.table.data.total);
                    table.data('total_pages', response.data.table.data.total_pages);
                    table.data('current_page', response.data.table.data.current_page);
                    table.data('per_page', response.data.table.data.per_page);
                    LakenodePro.paging(response.data.table.data.total_pages, response.data.table.data.current_page);
                    table.children('tbody').text('');
                    $('#view_customercategorydetails_total,.customercategory_details_noofsale').text(response.data.table.data.total);
                    var row_total = (table.data('current_page') - 1) * table.data('per_page') + 1;
                    $('#view_customercategorydetails_page_total').text(row_total);
                    var page_totals = (table.data('current_page') - 1) * table.data('per_page');
                    $('#view_customercategorydetails_page_perpage_total').text(page_totals + response.data.table.data.list.length);
                    var currency = LakenodePro.local.get('currencySign');
                    var rowTotal = response.data.table.data.total;
                    if (rowTotal === 0) {
                        $('.customercategoryactivity_content').hide();
                        $('#customercategoryactivity_img_hide').show();

                    } else {
                        $('#customercategoryactivity_img_hide').hide();
                        $('.customercategoryactivity_content').show();
                    }
                    var process_class = "badge badge-success-inverse";
                    var saleTotalValue = 0;
                    var returnTotalValue = 0;
                    var salesTotalQty = 0;
                    var returnTotalQty = 0;
                    for (var i = 0; i < response.data.table.data.list.length; i++) {
                        let row = response.data.table.data.list[i];
                        saleTotalValue += Number(row.items_total) || 0;
                        returnTotalValue += Number(row.items_return_total) || 0;
                        if (!row.sale_process || row.sale_process == 'Add') {
                            process_class = "badge badge-success-inverse";
                        } else if (row.sale_process == 'Edit') {
                            process_class = "badge badge-primary-inverse";
                        } else if (row.sale_process == 'PartialReturn') {
                            process_class = "badge badge-secondary-inverse";
                        } else {
                            process_class = "badge badge-danger-inverse";
                        }
                        let salesQty = 0;
                        $(row.items).each(function (key, val) {
                            salesQty += val.item_quantity;
                            salesTotalQty += val.item_quantity;
                        });
                        let returnQty = 0;
                        $(row.items_return).each(function (key, val) {
                            $(val.returnArray.returnValue).each(function (key, val) {
                                returnQty += val.item_quantity;
                                returnTotalQty += val.item_quantity;
                            });
                        });
                        let row_no = (table.data('current_page') - 1) * table.data('per_page') + i + 1;

                        // Prefer backend-provided string_date, but gracefully
                        // fall back to raw date fields so we never show the
                        // current time when no preformatted date is present.
                        let rawDate = row.string_date || row.date || row.created_date || row.updated_date;
                        let updateDate = rawDate ? LakenodePro.convertDate(rawDate) : '';
                        let trow = '<tr> <td scope="row" data-label="#">' + row_no + '</td> <td data-label="Sale">' + row.sales_id + '</td> <td class="export-date" data-label="Date">' + updateDate + '</td> <td class="text-center" data-label="Process"><span class="' + process_class + '">' + (row.sale_process || 'Add') + '</span></td> <td class="text-center text-danger" data-label="Return qty">' + returnQty + '</td> <td class="text-right text-danger" data-label="Return total">' + (/^[A-Z]{3}$/.test(row.currencyCode || '') ? row.currencyCode : currency) + '&nbsp;' + (Number(row.items_return_total) || 0).toFixed(Number.isInteger(row.currencyDigits) && row.currencyDigits >= 0 && row.currencyDigits <= 4 ? row.currencyDigits : 2) + '</td><td class="text-center text-success" data-label="Qty">' + salesQty + '</td><td class="text-right text-success" data-label="Total">' + (/^[A-Z]{3}$/.test(row.currencyCode || '') ? row.currencyCode : currency) + '&nbsp;' + (Number(row.items_total) || 0).toFixed(Number.isInteger(row.currencyDigits) && row.currencyDigits >= 0 && row.currencyDigits <= 4 ? row.currencyDigits : 2) + '</td></tr>';
                        $('#view_customercategorydetails').children('tbody').append(trow);
                        $('span.number').number(true, 2);
                    }

                    // Show summary values with clean rounding so we avoid
                    // long floating point tails like 1499.3600000000001
                    // Prefer the server's COMPLETE totals for this customer
                    // category, not a sum over just the loaded page.
                    var saleTotalDisplay =
                        response.data.total && response.data.total.length
                            ? Number(Number(response.data.total[0]).toFixed(2))
                            : Number(saleTotalValue.toFixed(2));
                    var returnTotalDisplay =
                        response.data.return_total && response.data.return_total.length
                            ? Number(Number(response.data.return_total[0]).toFixed(2))
                            : Number(returnTotalValue.toFixed(2));

                    $('.customercategory_details_totalsale').html(salesTotalQty);
                    $('.customercategory_details_totalreturn').html(returnTotalQty);
                    $('.customercategory_details_saletotalvalue').html(saleTotalDisplay);
                    $('.customercategory_details_returntotalvalue').html(returnTotalDisplay);
                    // Complete totals grouped by saved bill currency.
                    if (Array.isArray(response.data.currency_totals)) {
                        const formatTotals = field => response.data.currency_totals.map(group => {
                            const label = /^[A-Z]{3}$/.test(group.currencyCode || '') ? group.currencyCode : currency;
                            const digits = Number.isInteger(group.currencyDigits) && group.currencyDigits >= 0 && group.currencyDigits <= 4 ? group.currencyDigits : 2;
                            return label + ' ' + (Number(group[field]) || 0).toFixed(digits);
                        }).join(' · ') || currency + ' 0.00';
                        $('.customercategory_details_saletotalvalue').text(formatTotals('total'));
                        $('.customercategory_details_returntotalvalue').text(formatTotals('return_total'));
                    }
                    $('.customercategory_details_saletotalvalue, .customercategory_details_returntotalvalue')
                        .siblings('.display-currency').toggle(!Array.isArray(response.data.currency_totals));


                } else {
                    var customercategorysalesreport = [];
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
                        // Use the same date fallback for CSV export so the
                        // exported report matches the on-screen Date column.
                        let exportRawDate = val.string_date || val.date || val.created_date || val.updated_date;
                        let date = exportRawDate ? LakenodePro.convertDate(exportRawDate) : '';
                        let process = val.sale_process || 'Add';
                        let saleId = val.sales_id;
                        let returnTotal = val.items_return_total;
                        let saleTotal = val.items_total;
                        customercategorysalesreport.push({SalesId: saleId, Date: date, Process: process, NoOfReturn: returnQty, ReturnAmount: returnTotal, NoOfSale: salesQty, SaleAmount: saleTotal, Currency: /^[A-Z]{3}$/.test(val.currencyCode || '') ? val.currencyCode : (LakenodePro.local.get('currencySign') || '')});
                    });
                    LakenodePro.JSONToCSVConvertor(customercategorysalesreport, 'customercategory-sales-reports', true);
                    LakenodePro.customercategorydetails.customercategorydetailsTable();
                }

            }
            loader.find(".loadingSpinner:first").remove();
        }, function (xhr) {
            var response = jQuery.parseJSON(xhr.responseText);
            LakenodePro.alert(response.type, response.message);
        });
    },
    customercategorydetailsreportexport: function (index) {
        var type = $(index).data('id');
        LakenodePro.customercategorydetails.customercategorydetailsTable(type);
    }
};

/*end*/


/* Recent-sale rows in the category panes open that bill in Sales history. */
$(document).on('click', '#cc_doc_sales tr.cc-doc-sale-row, #cg_doc_sales tr.cg-doc-sale-row', function () {
    var id = $(this).data('id');
    if (id) { hasher.setHash('sales/' + id); }
});
