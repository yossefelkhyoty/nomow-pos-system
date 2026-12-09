// dashboard.js
const { ipcRenderer } = require('electron');

let currentPeriod = 'all';
let currentStartDate = null;
let currentEndDate = null;

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMoney(value) {
  return (Number(value) || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function paymentMethodLabel(method) {
  if (method === 'wallet') return 'محفظة إلكترونية';
  if (method === 'cash') return 'نقدي';
  return method || '—';
}

function statusBadgeClass(status) {
  if (status === 'نفد') return 'badge badge-danger';
  if (status === 'منخفض') return 'badge badge-warning';
  return 'badge badge-success';
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function addDaysToDateString(dateStr, days) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  date.setDate(date.getDate() + days);
  return getLocalDateString(date);
}

function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = String(dateStr).split('-');
  return `${d}/${m}/${y}`;
}

function countDays(startDate, endDate) {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const diff = Math.round((end - start) / 86400000);
  return diff >= 0 ? diff + 1 : 0;
}

const PERIOD_LABELS = {
  today: 'اليوم',
  yesterday: 'أمس',
  week: 'هذا الأسبوع',
  month: 'هذا الشهر',
  last_month: 'الشهر السابق',
  last30: 'آخر 30 يوماً',
  year: 'هذه السنة',
  all: 'كل الفترات',
  custom: 'فترة مخصصة'
};

// حساب بداية ونهاية الفترة المختارة
function getPeriodRange(period) {
  const now = new Date();
  const today = getLocalDateString(now);

  switch (period) {
    case 'today':
      return { start: today, end: today };

    case 'yesterday': {
      const day = addDaysToDateString(today, -1);
      return { start: day, end: day };
    }

    case 'week': {
      // الأسبوع يبدأ السبت (المتعارف عليه في مصر)
      const offset = (now.getDay() + 1) % 7;
      return { start: addDaysToDateString(today, -offset), end: today };
    }

    case 'month':
      return {
        start: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`,
        end: today
      };

    case 'last_month': {
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const year = lastMonth.getFullYear();
      const month = lastMonth.getMonth();
      const lastDay = new Date(year, month + 1, 0).getDate();
      return {
        start: `${year}-${pad2(month + 1)}-01`,
        end: `${year}-${pad2(month + 1)}-${pad2(lastDay)}`
      };
    }

    case 'last30':
      return { start: addDaysToDateString(today, -29), end: today };

    case 'year':
      return { start: `${now.getFullYear()}-01-01`, end: today };

    case 'custom': {
      const startInput = document.getElementById('customStartDate');
      const endInput = document.getElementById('customEndDate');
      return {
        start: startInput ? startInput.value : '',
        end: endInput ? endInput.value : ''
      };
    }

    case 'all':
    default:
      return { start: '2000-01-01', end: today };
  }
}

function updatePeriodSummary(period, start, end) {
  const el = document.getElementById('periodSummaryText');
  if (!el) return;

  const label = PERIOD_LABELS[period] || '';
  if (!start || !end) {
    el.textContent = 'اختر تاريخ البداية والنهاية ثم اضغط «تطبيق».';
    return;
  }

  if (period === 'today' || period === 'yesterday') {
    el.textContent = `${label} — ${formatShortDate(start)}`;
    return;
  }

  if (period === 'all') {
    el.textContent = `كل الحركات المسجلة حتى ${formatShortDate(end)}`;
    return;
  }

  const days = countDays(start, end);
  el.textContent = `${label} — من ${formatShortDate(start)} إلى ${formatShortDate(end)} (${days} ${days === 1 ? 'يوم' : 'أيام'})`;
}

function markActivePeriod(period) {
  document.querySelectorAll('.period-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.period === period);
  });
}

// تفعيل فترة جاهزة من أزرار التصفية
function selectPeriod(period) {
  currentPeriod = period;
  markActivePeriod(period);

  const customDates = document.getElementById('customDates');
  if (customDates) customDates.hidden = period !== 'custom';

  if (period === 'custom') {
    const startInput = document.getElementById('customStartDate');
    const endInput = document.getElementById('customEndDate');
    const now = new Date();
    if (startInput && !startInput.value) {
      startInput.value = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`;
    }
    if (endInput && !endInput.value) {
      endInput.value = getLocalDateString(now);
    }
    updatePeriodSummary('custom', startInput ? startInput.value : '', endInput ? endInput.value : '');
    if (startInput) startInput.focus();
    return;
  }

  loadDashboardData();
}

// تطبيق الفترة المخصصة بعد التحقق من التاريخين
function applyCustomRange() {
  const startInput = document.getElementById('customStartDate');
  const endInput = document.getElementById('customEndDate');
  if (!startInput || !endInput) return;

  if (!startInput.value || !endInput.value) {
    showNotification('اختر تاريخ البداية وتاريخ النهاية أولاً', 'error');
    return;
  }

  if (startInput.value > endInput.value) {
    const temp = startInput.value;
    startInput.value = endInput.value;
    endInput.value = temp;
  }

  currentPeriod = 'custom';
  markActivePeriod('custom');
  loadDashboardData();
}

// تحميل بيانات الداشبورد
async function loadDashboardData() {
  const period = currentPeriod;
  const range = getPeriodRange(period);
  if (!range.start || !range.end) return;

  currentStartDate = range.start;
  currentEndDate = range.end;
  updatePeriodSummary(period, range.start, range.end);

  try {
    const dashboardData = await ipcRenderer.invoke('get-dashboard-data', {
      startDate: range.start,
      endDate: range.end
    });

    updateDashboard(dashboardData);
  } catch (error) {
    console.error('Error loading dashboard data:', error);
    showNotification('حدث خطأ في تحميل بيانات لوحة التحكم', 'error');
  }
}

// تحديث الداشبورد بالبيانات
function updateDashboard(data = {}) {
  document.getElementById('totalSales').textContent = formatMoney(data.totalSales);
  document.getElementById('walletPaid').textContent = formatMoney(data.walletPaid);
  document.getElementById('totalPaid').textContent = formatMoney(data.totalPaid);
  document.getElementById('outstanding').textContent = formatMoney(data.outstanding);

  document.getElementById('totalProducts').textContent = Number(data.totalProducts) || 0;
  document.getElementById('lowStockProducts').textContent = Number(data.lowStockProducts) || 0;
  document.getElementById('totalCustomers').textContent = Number(data.totalCustomers) || 0;
  document.getElementById('totalQuantity').textContent = Number(data.totalQuantity) || 0;

  displayTopProducts(Array.isArray(data.topProducts) ? data.topProducts : []);
  displayLeastProducts(Array.isArray(data.leastProducts) ? data.leastProducts : []);
  displayProductsSales(Array.isArray(data.productsSales) ? data.productsSales : []);
  displayRecentPayments(Array.isArray(data.recentPayments) ? data.recentPayments : []);
  displayLowStock(Array.isArray(data.lowStockList) ? data.lowStockList : []);
  displayDailyChart(Array.isArray(data.dailySales) ? data.dailySales : []);
}

function productCard(product, index) {
  const card = document.createElement('div');
  card.className = 'product-card';
  card.onclick = () => showProductDetails(product);
  card.innerHTML = `
    <div class="product-rank">${index + 1}</div>
    <div class="product-info">
      <h4>${escapeHtml(product.name)}</h4>
      <p class="product-serial">${escapeHtml(product.serial_number || 'بدون سيريال')}</p>
      <div class="product-stats">
        <span>الكمية المباعة: <strong>${Number(product.totalQuantity) || 0}</strong></span>
        <span>قيمة المبيعات: <strong>${formatMoney(product.totalRevenue)}</strong></span>
        <span>المخزون: <strong>${Number(product.stock) || 0}</strong></span>
        <span class="${statusBadgeClass(product.status)}">${escapeHtml(product.status || '—')}</span>
      </div>
    </div>
    <div class="product-arrow"><svg class="ui-icon only"><use href="#i-search"></use></svg></div>
  `;
  return card;
}

function emptyState(text) {
  const p = document.createElement('p');
  p.className = 'no-data';
  p.textContent = text;
  return p;
}

function displayTopProducts(products) {
  const container = document.getElementById('topProductsList');
  if (!container) return;
  container.innerHTML = '';
  if (products.length === 0) {
    container.appendChild(emptyState('لا توجد مبيعات منتجات في الفترة المحددة'));
    return;
  }
  products.forEach((product, index) => container.appendChild(productCard(product, index)));
}

function displayLeastProducts(products) {
  const container = document.getElementById('leastProductsList');
  if (!container) return;
  container.innerHTML = '';
  if (products.length === 0) {
    container.appendChild(emptyState('لا توجد منتجات مسجلة'));
    return;
  }
  products.forEach((product, index) => container.appendChild(productCard(product, index)));
}

function displayProductsSales(products) {
  const container = document.getElementById('productsSalesList');
  if (!container) return;
  container.innerHTML = '';

  if (products.length === 0) {
    container.appendChild(emptyState('لا توجد حركة مبيعات منتجات في الفترة المحددة'));
    return;
  }

  const table = document.createElement('table');
  table.className = 'dashboard-table';
  table.innerHTML = `
    <thead>
      <tr>
        <th>المنتج</th>
        <th>السيريال</th>
        <th>الفئة</th>
        <th>مبيعات العملاء</th>
        <th>مبيعات الرئيسية</th>
        <th>صافي الكمية</th>
        <th>قيمة المبيعات</th>
        <th>المخزون</th>
        <th>الحالة</th>
      </tr>
    </thead>
    <tbody></tbody>
  `;

  const tbody = table.querySelector('tbody');
  products.forEach((product) => {
    const row = document.createElement('tr');
    row.style.cursor = 'pointer';
    row.onclick = () => showProductDetails(product);
    row.innerHTML = `
      <td><strong>${escapeHtml(product.name)}</strong></td>
      <td>${escapeHtml(product.serial_number || '—')}</td>
      <td>${escapeHtml(product.category || '—')}</td>
      <td>${Number(product.customerQuantity) || 0}</td>
      <td>${Number(product.mainQuantity) || 0}</td>
      <td><strong>${Number(product.totalQuantity) || 0}</strong></td>
      <td>${formatMoney(product.totalRevenue)}</td>
      <td>${Number(product.stock) || 0}</td>
      <td><span class="${statusBadgeClass(product.status)}">${escapeHtml(product.status || '—')}</span></td>
    `;
    tbody.appendChild(row);
  });

  container.appendChild(table);
}

function displayRecentPayments(payments) {
  const container = document.getElementById('recentPaymentsList');
  if (!container) return;
  container.innerHTML = '';

  if (payments.length === 0) {
    container.appendChild(emptyState('لا توجد مدفوعات في الفترة المحددة'));
    return;
  }

  const table = document.createElement('table');
  table.className = 'dashboard-table';
  table.innerHTML = `
    <thead>
      <tr>
        <th>العميل</th>
        <th>المبلغ</th>
        <th>طريقة الدفع</th>
        <th>التاريخ</th>
        <th>الوقت</th>
        <th>ملاحظات</th>
      </tr>
    </thead>
    <tbody></tbody>
  `;

  const tbody = table.querySelector('tbody');
  payments.forEach((payment) => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${escapeHtml(payment.customer_name || 'عميل محذوف')}</td>
      <td><strong>${formatMoney(payment.amount)}</strong></td>
      <td>${escapeHtml(paymentMethodLabel(payment.payment_method))}</td>
      <td>${escapeHtml(payment.date || '—')}</td>
      <td>${escapeHtml(payment.time || '—')}</td>
      <td>${escapeHtml(payment.notes || '—')}</td>
    `;
    tbody.appendChild(row);
  });

  container.appendChild(table);
}

function displayLowStock(products) {
  const container = document.getElementById('lowStockList');
  if (!container) return;
  container.innerHTML = '';

  if (products.length === 0) {
    container.appendChild(emptyState('لا توجد منتجات منخفضة المخزون حالياً'));
    return;
  }

  const table = document.createElement('table');
  table.className = 'dashboard-table';
  table.innerHTML = `
    <thead>
      <tr>
        <th>المنتج</th>
        <th>السيريال</th>
        <th>الفئة</th>
        <th>الكمية الحالية</th>
        <th>الحد الأدنى</th>
        <th>الحالة</th>
      </tr>
    </thead>
    <tbody></tbody>
  `;

  const tbody = table.querySelector('tbody');
  products.forEach((product) => {
    const status = Number(product.quantity) <= 0 ? 'نفد' : 'منخفض';
    const row = document.createElement('tr');
    row.innerHTML = `
      <td><strong>${escapeHtml(product.name)}</strong></td>
      <td>${escapeHtml(product.serial_number || '—')}</td>
      <td>${escapeHtml(product.category || '—')}</td>
      <td>${Number(product.quantity) || 0}</td>
      <td>${Number(product.min_quantity) || 0}</td>
      <td><span class="${statusBadgeClass(status)}">${status}</span></td>
    `;
    tbody.appendChild(row);
  });

  container.appendChild(table);
}

function displayDailyChart(days) {
  const container = document.getElementById('dailySalesChart');
  if (!container) return;
  container.innerHTML = '';

  if (days.length === 0) {
    container.appendChild(emptyState('لا توجد بيانات'));
    return;
  }

  const maxValue = Math.max(...days.map((day) => Math.abs(Number(day.total) || 0)), 0);
  const maxEl = document.getElementById('chartMax');
  if (maxEl) maxEl.textContent = formatMoney(maxValue);

  const first = days[0]?.date || '';
  const last = days[days.length - 1]?.date || '';
  const rangeEl = document.getElementById('chartRangeLabel');
  if (rangeEl) rangeEl.textContent = `${first} → ${last}`;

  days.forEach((day) => {
    const value = Number(day.total) || 0;
    const height = maxValue > 0 ? Math.max(4, Math.round((Math.abs(value) / maxValue) * 100)) : 4;
    const item = document.createElement('div');
    item.className = 'mini-bar-item';
    item.title = `${day.date}: ${formatMoney(value)} جنيه`;
    item.innerHTML = `
      <span class="mini-bar-value">${value > 0 ? formatMoney(value) : ''}</span>
      <div class="mini-bar-track">
        <div class="mini-bar ${value < 0 ? 'negative' : ''}" style="height:${height}%"></div>
      </div>
      <span class="mini-bar-label">${String(day.date || '').slice(5)}</span>
    `;
    container.appendChild(item);
  });
}

async function showProductDetails(product) {
  if (!product || !product.product_id) return;
  try {
    const details = await ipcRenderer.invoke('get-product-dashboard-details', {
      productId: product.product_id,
      startDate: currentStartDate,
      endDate: currentEndDate
    });

    if (!details) {
      showNotification('لم يتم العثور على بيانات هذا المنتج', 'warning');
      return;
    }

    const nameEl = document.getElementById('modalProductName');
    const contentEl = document.getElementById('modalProductDetails');
    if (!nameEl || !contentEl) return;

    nameEl.textContent = product.name;
    contentEl.innerHTML = `
      <div class="details-grid">
        <div class="detail-item">
          <span class="detail-label">الكمية المباعة من العملاء (صافي):</span>
          <span class="detail-value">${Number(details.quantityFromCustomers) || 0} قطعة</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">الكمية المباعة من الرئيسية:</span>
          <span class="detail-value">${Number(details.quantityFromMain) || 0} قطعة</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">المرتجعات:</span>
          <span class="detail-value">${Number(details.customerReturnQty) || 0} قطعة — ${formatMoney(details.customerReturnsTotal)} جنيه</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">المخزون الحالي:</span>
          <span class="detail-value">${Number(details.product?.quantity) || 0} قطعة</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">سعر البيع:</span>
          <span class="detail-value">${formatMoney(details.product?.price)} جنيه</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">سعر العملاء:</span>
          <span class="detail-value">${formatMoney(details.product?.wholesale_price)} جنيه</span>
        </div>
        <div class="detail-item highlight">
          <span class="detail-label">إجمالي الكمية المباعة:</span>
          <span class="detail-value">${Number(details.totalQuantity) || 0} قطعة</span>
        </div>
        <div class="detail-item highlight">
          <span class="detail-label">إجمالي قيمة المبيعات:</span>
          <span class="detail-value">${formatMoney(details.totalRevenue)} جنيه</span>
        </div>
      </div>
    `;

    const modal = document.getElementById('productModal');
    if (modal) modal.classList.remove('hidden');
  } catch (error) {
    console.error('Error loading product details:', error);
    showNotification('حدث خطأ في تحميل تفاصيل المنتج', 'error');
  }
}

function closeProductModal() {
  const modal = document.getElementById('productModal');
  if (modal) modal.classList.add('hidden');
}

function scrollToSection(id) {
  const section = document.getElementById(id);
  if (section) section.scrollIntoView({ behavior: 'smooth' });
}

function loadPage(page) {
  ipcRenderer.send('load-page', page);
}

function showNotification(message, type = 'info') {
  const box = document.getElementById('globalNotification');
  if (!box) return;
  box.className = 'alert ' + type;
  box.textContent = message;
  box.classList.remove('hidden');
  setTimeout(() => box.classList.add('hidden'), 6000);
}

async function exportDatabaseCopy() {
  try {
    const result = await ipcRenderer.invoke('export-database-copy');
    if (!result || result.canceled) return;
    if (result.success) {
      showNotification(`تم حفظ النسخة الاحتياطية في: ${result.path}`, 'success');
    } else {
      showNotification(result.error || 'فشل إنشاء النسخة الاحتياطية', 'error');
    }
  } catch (error) {
    console.error('Export database error:', error);
    showNotification('حدث خطأ أثناء تصدير النسخة الاحتياطية', 'error');
  }
}

async function exportAllDataJson() {
  try {
    const result = await ipcRenderer.invoke('export-all-data-json');
    if (!result || result.canceled) return;
    if (result.success) {
      showNotification(`تم تصدير كل البيانات إلى: ${result.path}`, 'success');
    } else {
      showNotification(result.error || 'فشل تصدير البيانات', 'error');
    }
  } catch (error) {
    console.error('Export JSON error:', error);
    showNotification('حدث خطأ أثناء تصدير البيانات', 'error');
  }
}

async function restoreDatabaseBackup() {
  try {
    const filePath = await ipcRenderer.invoke('select-backup-file');
    if (!filePath) return;

    const result = await ipcRenderer.invoke('restore-database-backup', filePath);
    if (result && result.success) {
      showNotification('تمت الاستعادة، جاري إعادة تشغيل البرنامج...', 'success');
    } else if (result && result.canceled) {
      // ألغى المستخدم من نافذة التأكيد
    } else {
      showNotification((result && result.error) || 'فشل استعادة النسخة الاحتياطية', 'error');
    }
  } catch (error) {
    console.error('Restore database error:', error);
    showNotification('حدث خطأ أثناء استعادة النسخة الاحتياطية', 'error');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.selectPeriod = selectPeriod;
  window.applyCustomRange = applyCustomRange;
  window.loadDashboardData = loadDashboardData;

  markActivePeriod(currentPeriod);
  loadDashboardData();
  updateNotificationBadge();
  setInterval(updateNotificationBadge, 30000);

  const scrollTopBtn = document.getElementById('scrollTopBtn');
  const scrollBottomBtn = document.getElementById('scrollBottomBtn');
  if (scrollTopBtn) {
    scrollTopBtn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (scrollBottomBtn) {
    scrollBottomBtn.onclick = () => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }
});

// ✅ وظيفة تحديث شارة التنبيهات (الجرس الاحمر)
async function updateNotificationBadge() {
  try {
    const lowStockProducts = await ipcRenderer.invoke('get-low-stock-products');
    const badge = document.getElementById('notificationBadge');
    if (!badge) return;
    if (Array.isArray(lowStockProducts) && lowStockProducts.length > 0) {
      badge.textContent = lowStockProducts.length;
      badge.style.display = 'inline-block';
    } else {
      badge.style.display = 'none';
    }
  } catch (err) {
    console.error('Error updating badge:', err);
  }
}
