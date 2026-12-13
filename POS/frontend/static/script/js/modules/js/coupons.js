/*
 * Coupons - admin screen (a tab in Settings) and the till helper.
 *
 * A coupon is a discount code. It is either a percentage or a fixed amount off
 * the bill; the fixed amount is in the branch's own currency, so nothing here
 * assumes a symbol or a country. One coupon row covers both a shared campaign
 * code (usage limits, one use per customer) and a unique one-time code
 * (usage limit 1). The till uses validate() to check a code against a live bill.
 */
LakenodePro.coupons = {
  currencySign: function () {
    return LakenodePro.local.get('currencySign') || '';
  },

  num: function (v, d) {
    var n = parseFloat(v);
    return isFinite(n) ? n : d;
  },

  esc: function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m];
    });
  },

  fmtDate: function (d) {
    if (!d) return '';
    var dt = new Date(d);
    return isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 10);
  },

  // --------------------------------- list ---------------------------------

  load: function () {
    LakenodePro.get('coupons', function (res) {
      if (!res || res.type !== 'success') {
        LakenodePro.alert((res && res.type) || 'error', (res && res.message) || 'Failed to load coupons');
        return;
      }
      LakenodePro.coupons.render(res.data || []);
    });
  },

  render: function (rows) {
    var sign = LakenodePro.coupons.currencySign();
    var body = $('#coupons_table_body').empty();
    if (!rows.length) {
      body.append('<tr><td colspan="6" class="text-center text-muted py-3"><lang class="lang_no_coupons_yet">No coupons yet.</lang></td></tr>');
      return;
    }
    rows.forEach(function (c) {
      var value = c.type === 'fixed' ? sign + LakenodePro.coupons.num(c.value, 0) : LakenodePro.coupons.num(c.value, 0) + '%';
      var window =
        (c.start_date ? LakenodePro.coupons.fmtDate(c.start_date) : '…') +
        ' → ' +
        (c.end_date ? LakenodePro.coupons.fmtDate(c.end_date) : '…');
      var used = (c.times_used || 0) + (Number(c.usage_limit) > 0 ? ' / ' + c.usage_limit : '');
      var active = c.active
        ? '<span class="badge badge-success-inverse"><lang class="lang_active">Active</lang></span>'
        : '<span class="badge badge-danger-inverse"><lang class="lang_off">Off</lang></span>';
      var actions =
        '<a href="javascript:void(0)" class="point-cursor mr-2 coupon-edit" data-id="' + c._id + '" title="Edit" data-t-title="lang_edit_title"><i class="feather icon-edit"></i></a>' +
        '<a href="javascript:void(0)" class="point-cursor text-danger coupon-del" data-id="' + c._id + '" title="Delete" data-t-title="lang_delete"><i class="feather icon-trash"></i></a>';
      body.append(
        '<tr>' +
          '<td><strong>' + LakenodePro.coupons.esc(c.code) + '</strong>' +
          (c.description ? '<div class="text-muted small">' + LakenodePro.coupons.esc(c.description) + '</div>' : '') + '</td>' +
          '<td>' + value + '</td>' +
          '<td class="small">' + window + '</td>' +
          '<td>' + used + '</td>' +
          '<td>' + active + '</td>' +
          '<td class="text-center">' + actions + '</td>' +
        '</tr>'
      );
    });
    // keep a copy so edit can repopulate without another round-trip
    LakenodePro.coupons._rows = rows;
  },

  // --------------------------------- form ---------------------------------

  newForm: function () {
    LakenodePro.coupons.fill({ type: 'percent', active: true });
    $('#coupon_form_id').val('');
    $('#coupon_form_title').text(LakenodePro.i18n.t('lang_new_coupon', 'New coupon'));
    $('#coupons_form_wrap').show();
    $('#coupon_code').focus();
  },

  editForm: function (id) {
    var c = (LakenodePro.coupons._rows || []).find(function (x) {
      return String(x._id) === String(id);
    });
    if (!c) return;
    LakenodePro.coupons.fill(c);
    $('#coupon_form_id').val(c._id);
    $('#coupon_form_title').text(LakenodePro.i18n.t('lang_edit_coupon', 'Edit coupon'));
    $('#coupons_form_wrap').show();
  },

  hideForm: function () {
    $('#coupons_form_wrap').hide();
  },

  fill: function (c) {
    c = c || {};
    $('#coupon_code').val(c.code || '');
    $('#coupon_description').val(c.description || '');
    $('#coupon_type').val(c.type || 'percent');
    $('#coupon_value').val(c.value != null ? c.value : 0);
    $('#coupon_min_spend').val(c.min_spend != null ? c.min_spend : 0);
    $('#coupon_max_discount').val(c.max_discount != null ? c.max_discount : 0);
    $('#coupon_start_date').val(LakenodePro.coupons.fmtDate(c.start_date));
    $('#coupon_end_date').val(LakenodePro.coupons.fmtDate(c.end_date));
    $('#coupon_usage_limit').val(c.usage_limit != null ? c.usage_limit : 0);
    $('#coupon_per_customer_limit').val(c.per_customer_limit != null ? c.per_customer_limit : 0);
    $('#coupon_active').prop('checked', c.active === undefined ? true : c.active === true || c.active === 'true');
    $('.coupon-currency-label').text(LakenodePro.coupons.currencySign() || 'currency');
  },

  collect: function () {
    return {
      code: ($('#coupon_code').val() || '').trim(),
      description: ($('#coupon_description').val() || '').trim(),
      type: $('#coupon_type').val() || 'percent',
      value: LakenodePro.coupons.num($('#coupon_value').val(), 0),
      min_spend: LakenodePro.coupons.num($('#coupon_min_spend').val(), 0),
      max_discount: LakenodePro.coupons.num($('#coupon_max_discount').val(), 0),
      start_date: $('#coupon_start_date').val() || null,
      end_date: $('#coupon_end_date').val() || null,
      usage_limit: LakenodePro.coupons.num($('#coupon_usage_limit').val(), 0),
      per_customer_limit: LakenodePro.coupons.num($('#coupon_per_customer_limit').val(), 0),
      active: $('#coupon_active').is(':checked'),
    };
  },

  save: function () {
    var data = LakenodePro.coupons.collect();
    if (!data.code) {
      LakenodePro.alert('error', LakenodePro.i18n.t('lang_a_coupon_code_is_required', 'A coupon code is required.'));
      return;
    }
    var id = $('#coupon_form_id').val();
    var done = function (res) {
      LakenodePro.alert((res && res.type) || 'error', (res && res.message) || 'Could not save coupon');
      if (res && res.type === 'success') {
        LakenodePro.coupons.hideForm();
        LakenodePro.coupons.load();
      }
    };
    if (id) LakenodePro.put({ url: 'coupons/' + id, data: JSON.stringify(data) }, done);
    else LakenodePro.post({ url: 'coupons', data: JSON.stringify(data) }, done);
  },

  remove: function (id) {
    LakenodePro.delete('coupons/' + id, function (res) {
      LakenodePro.alert((res && res.type) || 'error', (res && res.message) || 'Could not delete');
      if (res && res.type === 'success') LakenodePro.coupons.load();
    });
  },

  // --------------------------------- till ---------------------------------
  // The cashier types a code and applies it; the server (validate) checks it
  // against the live bill, the customer and the coupon's limits and returns the
  // discount. We only remember the code - the sale is priced on the server.

  tillState: { code: null, discount: 0 },

  currentBill: function () {
    if (LakenodePro.loyalty && LakenodePro.loyalty.currentBill) return LakenodePro.loyalty.currentBill();
    var g = parseFloat($('#grand_total').val() || '');
    return isFinite(g) ? g : 0;
  },

  codeForPayload: function () {
    return LakenodePro.coupons.tillState && LakenodePro.coupons.tillState.code
      ? LakenodePro.coupons.tillState.code
      : '';
  },

  // Refresh the till totals so the coupon discount shows in Pay Total / Discount.
  recalc: function () {
    if (window.LakenodePro && LakenodePro.sales && LakenodePro.sales.calculation &&
        LakenodePro.sales.calculation.salesTableRowCart) {
      LakenodePro.sales.calculation.salesTableRowCart();
    }
  },

  // Toggle the till coupon control between its entry state (icon + input +
  // Apply) and its applied state (icon + green summary chip + remove ×), all on
  // one line. The × only exists once a coupon is on; removing it returns to the
  // entry state. Errors keep the entry state and show below in red.
  setApplied: function (applied, html) {
    if (applied) {
      $('#sales_coupon_applied').html(html || '').show();
      $('#sales_coupon_clear').show();
      $('#sales_coupon_code, #sales_coupon_apply').hide();
    } else {
      $('#sales_coupon_applied').empty().hide();
      $('#sales_coupon_clear').hide();
      $('#sales_coupon_code, #sales_coupon_apply').show();
    }
  },

  tillClear: function () {
    LakenodePro.coupons.tillState = { code: null, discount: 0 };
    $('#sales_coupon_code').val('');
    $('#sales_coupon_status').empty();
    LakenodePro.coupons.setApplied(false);
    LakenodePro.coupons.recalc();
  },

  tillApply: function () {
    var code = ($('#sales_coupon_code').val() || '').trim();
    if (!code) {
      LakenodePro.coupons.tillState = { code: null, discount: 0 };
      $('#sales_coupon_status').empty();
      LakenodePro.coupons.setApplied(false);
      LakenodePro.coupons.recalc();
      return;
    }
    var bill = LakenodePro.coupons.currentBill();
    var customerId = $('#sales_new_customer_id').val() || null;
    LakenodePro.post(
      { url: 'coupons/validate', data: JSON.stringify({ code: code, billTotal: bill, customerId: customerId }) },
      function (res) {
        var d = res && res.data;
        if (!res || res.type !== 'success' || !d) {
          LakenodePro.coupons.tillState = { code: null, discount: 0 };
          LakenodePro.coupons.setApplied(false);
          $('#sales_coupon_status').html(
            '<span class="text-danger">' + LakenodePro.coupons.esc((res && res.message) || 'Coupon not accepted') + '</span>'
          );
          LakenodePro.coupons.recalc();
          return;
        }
        LakenodePro.coupons.tillState = { code: d.code, discount: d.discount };
        var sign = d.currency || LakenodePro.coupons.currencySign() || '';
        $('#sales_coupon_code').val(d.code);
        LakenodePro.coupons.setApplied(true,
          '<i class="feather icon-check"></i> &minus;' + sign + LakenodePro.coupons.fmtMoney(d.discount) +
            ' with ' + LakenodePro.coupons.esc(d.code) + (d.capped ? ' &middot; capped' : ''));
        $('#sales_coupon_status').empty();
        LakenodePro.coupons.recalc();
      }
    );
  },

  fmtMoney: function (n) {
    n = Math.round((parseFloat(n) || 0) * 100) / 100;
    return n % 1 === 0 ? String(n) : n.toFixed(2);
  },
};

$(document).on('click', '#sales_coupon_apply', function () {
  LakenodePro.coupons.tillApply();
});
$(document).on('click', '#sales_coupon_clear', function () {
  LakenodePro.coupons.tillClear();
});

// Form/list event wiring (delegated so it survives tab loads).
$(document).on('click', '#coupons_new', function () {
  LakenodePro.coupons.newForm();
});
$(document).on('click', '#coupon_form_cancel', function () {
  LakenodePro.coupons.hideForm();
});
$(document).on('click', '#coupon_form_save', function () {
  LakenodePro.coupons.save();
});
$(document).on('click', '.coupon-edit', function () {
  LakenodePro.coupons.editForm($(this).data('id'));
});
$(document).on('click', '.coupon-del', function () {
  var id = $(this).data('id');
  if (window.confirm('Delete this coupon? Past redemptions are kept for the record.')) {
    LakenodePro.coupons.remove(id);
  }
});
// Percentage caps at 100; a fixed coupon has no percent cap.
$(document).on('change', '#coupon_type', function () {
  var isPercent = $(this).val() === 'percent';
  $('#coupon_max_discount_wrap').toggle(isPercent);
});
