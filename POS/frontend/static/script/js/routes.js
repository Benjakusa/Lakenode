var currentHash = '';
/*
 * The report pages live in a lazy chunk (bundle-split slice 2). A route
 * whose module is not on the window yet loads the chunk once and retries;
 * a module the chunk does not know either is a real error and says so.
 */
function withModule(module, run) {
    var indianReport = ['gstrone', 'gstrtwo', 'gstrtwob', 'gstrthree', 'gstrnine', 'gstreadiness'].includes(String(module).toLowerCase());
    if (indianReport && !['india', 'in', 'ind'].includes(String(LakenodePro.local.get('country_setting') || '').trim().toLowerCase())) {
        hasher.setHash('taxsummaryreport');
        return;
    }
    if (LakenodePro[module]) { run(); return; }
    if (LakenodePro.lazy && LakenodePro.lazy._sets && LakenodePro.lazy._sets.reports) {
        LakenodePro.lazy.load('reports').then(function () {
            if (LakenodePro[module]) { run(); }
            else { console.error('[routes] unknown module: ' + module); }
        });
        return;
    }
    console.error('[routes] unknown module: ' + module);
}

$(document).ready(function () {
    var DEFAULT_HASH = 'dashboard';
    var RECORD_ID = 1;
    crossroads.addRoute('{module}/new', function (module) {
        withModule(module, function () { LakenodePro[module].showAdd(); });
    });
    crossroads.addRoute('{module}/{id}/return', function (module, id) {
        // A sales refund is a restricted action - a cashier who can't refund on
        // their own needs a manager to approve it before the return screen opens.
        if (module === 'sales' && LakenodePro.posCan && !LakenodePro.posCan('refund')) {
            LakenodePro.requireManagerApproval('refund',
                { saleId: id, prompt: "A refund needs a manager's approval." },
                function (approval) {
                    // Stash the token so the return submission can prove approval
                    // to the server (valid ~5 min, i.e. long enough to finish).
                    LakenodePro._refundApprovalToken = approval && approval.approval_token;
                    withModule(module, function () { LakenodePro[module].view.returnPage(module, id); });
                });
            return;
        }
        withModule(module, function () { LakenodePro[module].view.returnPage(module, id); });
    });
    crossroads.addRoute('{module}/{id}/edit', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showEdit(id); });
    });
    crossroads.addRoute('{module}/{id}/delete', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showDelete(id); });
    });
    crossroads.addRoute('{module}/{id}/transaction', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showTransaction(id); });
    });
    crossroads.addRoute('{module}/{id}/pdf', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showPdf(id); });
    });
    crossroads.addRoute('{module}/{id}/received', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showReceived(id); });
    });
    crossroads.addRoute('{module}/{id}/print', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showPrint(id); });
    });
    crossroads.addRoute('{module}/new/{id}/print', function (module, id) {
        withModule(module, function () { LakenodePro[module].showPrint(id); });
    });
    crossroads.addRoute('{module}/{id}/whatsapp', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showWhatsapp(id); });
    });
    crossroads.addRoute('{module}/{id}/{phone}/{name}/sms', function (module, id, phone, name) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showSMS(id, phone, name); });
    });
    crossroads.addRoute('{module}/{id}/returnprint', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showReturnPrint(id); });
    });
    crossroads.addRoute('{module}/{id}/restore', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].restoreDetails(id); });
    });
    crossroads.addRoute('{module}/{id}/hold', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showHold(id); });
    });
    crossroads.addRoute('kotorder/new/{table_number}/', function (table_number) {
        if (LakenodePro.kotorder && typeof LakenodePro.kotorder.showAdd === 'function') {
            LakenodePro.kotorder.preSelectedTable = table_number;

            if (LakenodePro.sales) {
                LakenodePro.sales.selectedTable = null;
            }

            LakenodePro.kotorder.showAdd();
            $('.kotorder').click();
        }
    });
    crossroads.addRoute('kotorder/new/{table_number}/{pax_count}', function (table_number, pax_count) {
        if (LakenodePro.kotorder && typeof LakenodePro.kotorder.showAdd === 'function') {
            LakenodePro.kotorder.preSelectedTable = table_number;
            LakenodePro.kotorder.preSelectedPax = pax_count;

            if (LakenodePro.sales) {
                LakenodePro.sales.selectedTable = null;
            }

            LakenodePro.kotorder.showAdd();
            $('.kotorder').click();
        }
    });
    crossroads.addRoute('kot/{table_number}', function (table_number) {
        if (LakenodePro.kot && typeof LakenodePro.kot.showDataTablePage === 'function') {
            LakenodePro.kot.showDataTablePage('kot', table_number);
            $('.kot').click();
        }
    });
    crossroads.addRoute('extensions/{extensionId}/find/{target}/{recordId}', function (extensionId, target, recordId) {
        if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(target) || !/^[A-Za-z0-9_-]{1,96}$/.test(recordId)) return;
        withModule('extensions', function () { LakenodePro.extensions.showDetails(extensionId, null, {target: target, id: recordId}); });
    });
    crossroads.addRoute('{module}/{id}', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showDetails(id); });
    });
    crossroads.addRoute('{module}/{id}/barcode', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showBarcode(id); });
    });
    crossroads.addRoute('{module}/{id}/clone', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showClone(id); });
    });
    crossroads.addRoute('{module}/{id}/change', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showChange(id); });
    });
    crossroads.addRoute('{module}/{id}/details', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showModuleDetails(id); });
    });
    crossroads.addRoute('{module}/{id}/product', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showModuleProductDetails(id); });
    });
    crossroads.addRoute('{module}/{id}/sales', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showModuleSalesDetails(id); });
    });
    crossroads.addRoute('{module}/{id}/receivings', function (module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].showModuleReceivingsDetails(id); });
    });
    crossroads.addRoute('{module}', function (module) {
        withModule(module, function () {
            if (typeof LakenodePro[module].showDataTablePage === 'function') {
                LakenodePro[module].showDataTablePage(module);
                $('.' + module).click();
                // A first visit can finish after parseHash when the reports bundle loads.
                if (currentHash === module && LakenodePro.reportGroupForRoute(module)) markSidebar(module);
            } else {
                console.error('Module not found or showDataTablePage not defined for:', module);
            }
        });
    });
    crossroads.addRoute('{page}/new/{name}', function (module, name) {
        withModule(module, function () { LakenodePro[module].triggerAddNew(module); });
    });
    crossroads.addRoute('{page}/default/{name}', function (module, name) {
        withModule(module, function () { LakenodePro[module].triggerDefault(name); });
    });

    crossroads.addRoute('{page}/{module}/{name}', function (page, module) {
        withModule(module, function () { LakenodePro[module].triggerModules(); });
    });
    crossroads.addRoute('{page}/{module}/{id}/edit', function (page, module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].triggerTaxEdit(id); });
    });
    crossroads.addRoute('{page}/{module}/{id}/delete', function (page, module, id) {
        RECORD_ID = id;
        withModule(module, function () { LakenodePro[module].triggerTaxDelete(id); });
    });
    crossroads.routed.add(function (request, data) {
        crossroads.resetState()
    });

    /*
     * SAY WHERE YOU ARE, in the left menu.
     *
     * The highlight was set in exactly one place: a shown.bs.tab handler in
     * settings.js, which fires when somebody CLICKS a pill. So it was right
     * after a click and wrong every other way a page is reached - a refresh, a
     * bookmark, the back button, a Features switch that routes you to the page
     * it configures, or any hasher.setHash() in the code. Land on
     * #/settings/tableorder any of those ways and the menu said nothing at
     * all, which on a settings screen that looks like every other settings
     * screen leaves nothing to tell you which one you are on.
     *
     * Done HERE because this is the one place every route change passes
     * through, whatever caused it. One rule, no list of callers to keep up to
     * date, and nothing to forget when a page is added.
     */
    function markSidebar(hash) {
        var $menu = $('.vertical-menu');
        if (!$menu.length) { return; }

        $menu.find('> li').removeClass('active');
        $menu.find('a.active').removeClass('active');

        /*
         * The longest matching prefix, so a page below a section still lights
         * the section: #/settings/tableorder/tables has no menu entry of its
         * own and belongs under Restaurant.
         */
        var parts = String(hash || '').split('/');
        var group = LakenodePro.reportGroupForRoute(parts[0]);
        var link = group ? $menu.find('#rgrp_' + group.name.toLowerCase() + '_page') : null;
        while (parts.length && !link) {
            var candidate = $menu.find('a[href="#/' + parts.join('/') + '"]').first();
            if (candidate.length) { link = candidate; break; }
            parts.pop();
        }
        if (!link) { return; }

        link.addClass('active');
        link.closest('li').addClass('active');

        /*
         * And open the rail panel it lives in, or the highlight is on a list
         * nobody can see. A refresh resets the rail to its first tab, so
         * without this the marked entry sits inside a hidden pane.
         *
         * The pane is switched, never the hash: settings.js listens for
         * shown.bs.tab and writes the hash back, so driving the tab from a
         * hash change is a loop waiting to happen. That listener is delegated
         * from #settings and this rail is not inside it, but the rule is worth
         * keeping anyway - a route handler that navigates is a route handler
         * that fights the user.
         */
        var pane = link.closest('.tab-pane');
        if (pane.length && !pane.hasClass('active')) {
            var rail = $('.vertical-menu-icon [href="#' + pane.attr('id') + '"]');
            if (rail.length && rail.tab) { rail.tab('show'); }
        }
    }

    function parseHash(newHash, oldHash) {
        currentHash = newHash;
        crossroads.parse(newHash);
        /*
         * After the route, not before. A route may redirect - a Features
         * switch lands on #/settings/modules - and marking first would light
         * the page nobody ended up on.
         */
        try {
            markSidebar(newHash);
        } catch (e) {
            /* A menu that fails to highlight must never stop a page loading. */
            console.warn('[routes] could not mark the sidebar:', e && e.message);
        }
    }

    hasher.initialized.add(parseHash);
    hasher.changed.add(parseHash);
    hasher.init();
    if (!hasher.getHash()) {
        hasher.setHash(DEFAULT_HASH)
    }
    /*
     * A '.page_url' click handler used to live here. It was dead twice over:
     * it bound non-delegated at ready to elements only created later (so it
     * attached to nothing), and its condition contained a non-empty string
     * literal as an || operand, making the else branch unreachable anyway.
     * The .page_url elements are plain hash links; the router handles them.
     */
})