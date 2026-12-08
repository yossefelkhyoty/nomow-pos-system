// products.js
const { ipcRenderer } = require('electron');

let products = [];
let editingProductId = null;
let categories = [];
let lowStockOnly = false;

/* ===== أدوات مساعدة ===== */

// أيقونة SVG من مكتبة الأيقونات الموجودة في products.html
function icon(name, extraClass = '') {
  return `<svg class="icon${extraClass ? ' ' + extraClass : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

// تأمين النص قبل وضعه داخل كود JavaScript في نافذة الطباعة
function jsString(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

function formatMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0.00';
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatInt(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return Math.round(num).toLocaleString('en-US');
}

function productCountLabel(count) {
  if (count === 1) return 'منتج واحد';
  if (count === 2) return 'منتجان';
  if (count >= 3 && count <= 10) return `${formatInt(count)} منتجات`;
  return `${formatInt(count)} منتج`;
}

function lowStockMessage(count) {
  if (count === 1) return 'منتج واحد وصل للحد الأدنى من المخزون';
  if (count === 2) return 'منتجان وصلا للحد الأدنى من المخزون';
  if (count >= 3 && count <= 10) return `${formatInt(count)} منتجات وصلت للحد الأدنى من المخزون`;
  return `${formatInt(count)} منتج وصل للحد الأدنى من المخزون`;
}

function isLowStock(product) {
  return (Number(product.quantity) || 0) <= (Number(product.min_quantity) || 0);
}

// تمييز الزر النشط في شريط التنقل
function highlightActiveNavButton() {
  const currentPage = window.location.pathname.split('/').pop() || 'products.html';

  const navButtons = document.querySelectorAll('nav button');
  navButtons.forEach(button => button.classList.remove('active'));

  const activeButton = document.querySelector(`nav button[onclick*="${currentPage}"]`);
  if (activeButton) {
    activeButton.classList.add('active');
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  // لو في id في الرابط → حمّل المنتج للتعديل مباشرة
  const params = new URLSearchParams(window.location.search);
  const productId = params.get('id');
  if (productId) {
    await loadProductById(productId);
  }

  await loadProducts(); // تأكد من تحميل المنتجات أولاً
  highlightActiveNavButton();
  setupEventListeners();
  updateNotificationBadge(); // تحديث شارة التنبيهات

  // إعداد حالة الاتصال
  setupConnectionStatus();

  // تحديث دوري للإشعارات كل 30 ثانية
  setInterval(updateNotificationBadge, 30000);
});

function setupEventListeners() {
  const form = document.getElementById('productForm');
  if (form) {
    form.addEventListener('submit', handleProductSubmit);
  }

  // إعداد Auto-fill لحقل السيريال نمبر
  const serialInput = document.getElementById('serialNumber');
  if (serialInput) {
    serialInput.addEventListener('blur', async () => {
      const serialNumber = serialInput.value.trim();
      if (serialNumber) {
        await autoFillProductFromSerial(serialNumber);
      }
    });

    serialInput.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const serialNumber = serialInput.value.trim();
        if (serialNumber) {
          await autoFillProductFromSerial(serialNumber);
          const nameInput = document.getElementById('productName');
          if (nameInput) {
            nameInput.focus();
          }
        }
      }
    });
  }

  const editForm = document.getElementById('editProductForm');
  if (editForm) {
    editForm.addEventListener('submit', handleEditProductSubmit);
  }
}

// ترتيب المنتجات: الأقل من الحد الأدنى أولاً ثم حسب الاسم
function sortProducts() {
  products.sort((a, b) => {
    const aIsLowStock = isLowStock(a);
    const bIsLowStock = isLowStock(b);

    if (aIsLowStock && !bIsLowStock) return -1;
    if (!aIsLowStock && bIsLowStock) return 1;

    if (aIsLowStock && bIsLowStock) {
      return (Number(a.quantity) || 0) - (Number(b.quantity) || 0);
    }

    return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
  });
}

// ✅ تحميل كل المنتجات
async function loadProducts() {
  try {
    const response = await ipcRenderer.invoke('get-products');
    products = Array.isArray(response.products) ? response.products : [];

    sortProducts();

    // استخراج الفئات الفريدة
    categories = [...new Set(products.map(p => p.category).filter(Boolean))];
    populateCategoryFilter();
    populateCategorySuggestions();

    updateSummary();
    renderProductsTable();
    checkLowStock();
  } catch (error) {
    console.error('Error loading products:', error);
    showNotification('تعذر تحميل المنتجات', 'error');
  }
}

// ✅ تحميل منتج واحد للتعديل
async function loadProductById(id) {
  try {
    const product = await ipcRenderer.invoke('get-product-by-id', parseInt(id));
    if (product) {
      document.getElementById('serialNumber').value = product.serial_number || '';
      document.getElementById('productName').value = product.name || '';
      document.getElementById('price').value = product.price ?? '';
      document.getElementById('wholesalePrice').value = product.wholesale_price ?? '';
      document.getElementById('purchasePrice').value = product.purchase_price ?? '';
      document.getElementById('quantity').value = product.quantity ?? '';
      document.getElementById('minQuantity').value = product.min_quantity ?? '';
      document.getElementById('category').value = product.category || '';
      editingProductId = product.id;
      setFormMode('edit');
    }
  } catch (err) {
    console.error('Error loading product by id:', err);
  }
}

function setFormMode(mode) {
  const btn = document.getElementById('productSubmitBtn');
  if (!btn) return;

  if (mode === 'edit') {
    btn.innerHTML = `${icon('save')} حفظ التعديلات`;
  } else {
    btn.innerHTML = `${icon('plus')} إضافة المنتج`;
  }
}

function resetProductForm() {
  const form = document.getElementById('productForm');
  if (form) form.reset();
  editingProductId = null;
  setFormMode('add');
}

// ✅ تحديث فلتر الفئات
function populateCategoryFilter() {
  const categoryFilter = document.getElementById('categoryFilter');
  if (!categoryFilter) return;

  const currentValue = categoryFilter.value;
  categoryFilter.innerHTML = '<option value="">جميع الفئات</option>';

  [...categories].sort((a, b) => String(a).localeCompare(String(b), 'ar')).forEach(category => {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    categoryFilter.appendChild(option);
  });

  categoryFilter.value = categories.includes(currentValue) ? currentValue : '';
}

// ✅ اقتراحات الفئات داخل نموذج الإضافة
function populateCategorySuggestions() {
  const datalist = document.getElementById('categorySuggestions');
  if (!datalist) return;

  datalist.innerHTML = '';
  [...new Set(categories)].forEach(category => {
    const option = document.createElement('option');
    option.value = category;
    datalist.appendChild(option);
  });
}

// ✅ تحديث بطاقات الملخص
function updateSummary() {
  const totalProducts = products.length;
  const totalUnits = products.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0);
  const stockValue = products.reduce((sum, p) => {
    const unitPrice = Number(p.purchase_price) || Number(p.price) || 0;
    return sum + (unitPrice * (Number(p.quantity) || 0));
  }, 0);
  const lowStockCount = products.filter(isLowStock).length;

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  setText('statTotalProducts', formatInt(totalProducts));
  setText('statTotalUnits', formatInt(totalUnits));
  setText('statLowStock', formatInt(lowStockCount));

  const valueEl = document.getElementById('statStockValue');
  if (valueEl) {
    valueEl.innerHTML = `${formatMoney(stockValue)} <small>ج.م</small>`;
  }
}

// ✅ رسم جدول المنتجات
function renderProductsTable() {
  applyFilters();
}

// ✅ تطبيق البحث + الفئة + فلتر المخزون المنخفض معاً
function applyFilters() {
  const searchInput = document.getElementById('searchProducts');
  const categoryFilter = document.getElementById('categoryFilter');
  const term = (searchInput?.value || '').trim().toLowerCase();
  const category = categoryFilter?.value || '';

  const filtered = products.filter(product => {
    const name = String(product.name || '').toLowerCase();
    const serial = String(product.serial_number || '').toLowerCase();

    if (term && !name.includes(term) && !serial.includes(term)) return false;
    if (category && String(product.category || '') !== category) return false;
    if (lowStockOnly && !isLowStock(product)) return false;

    return true;
  });

  renderProductRows(filtered);
  updateResultsCount(filtered.length);
}

// ✅ بحث بالاسم أو السيريال
function searchProducts() {
  applyFilters();
}

// ✅ فلترة حسب الفئة
function filterProducts() {
  applyFilters();
}

// ✅ تفعيل/إلغاء عرض المنتجات المنخفضة فقط
function toggleLowStockFilter() {
  lowStockOnly = !lowStockOnly;
  updateLowStockToggle();
  applyFilters();
}

function showOnlyLowStock() {
  if (!lowStockOnly) {
    lowStockOnly = true;
    updateLowStockToggle();
    applyFilters();
  }

  const table = document.querySelector('.products-table-wrap');
  if (table && typeof table.scrollIntoView === 'function') {
    table.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function updateLowStockToggle() {
  const toggle = document.getElementById('lowStockToggle');
  if (!toggle) return;

  toggle.classList.toggle('active', lowStockOnly);
  toggle.setAttribute('aria-pressed', lowStockOnly ? 'true' : 'false');
}

function updateResultsCount(count) {
  const counter = document.getElementById('productsCount');
  if (counter) counter.textContent = productCountLabel(count);
}

// ✅ عرض صفوف المنتجات
function renderProductRows(list) {
  const table = document.getElementById('productsTable');
  if (!table) return;

  if (!list.length) {
    table.innerHTML = `
      <tr>
        <td colspan="7">
          <div class="empty-state">
            <span class="empty-icon">${icon('box')}</span>
            <h3>لا توجد منتجات مطابقة</h3>
            <p>جرّب تغيير كلمة البحث أو الفئة المحددة.</p>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  table.innerHTML = list.map(product => {
    const id = Number(product.id);
    const name = escapeHtml(product.name || 'منتج بدون اسم');
    const serial = escapeHtml(product.serial_number || '—');
    const category = String(product.category || '').trim();

    const quantity = Number(product.quantity) || 0;
    const minQuantity = Number(product.min_quantity) || 0;
    const stockClass = quantity <= 0 ? 'stock-out' : (quantity <= minQuantity ? 'stock-low' : 'stock-ok');

    const purchasePrice = Number(product.purchase_price) > 0
      ? `<td class="price-cell muted-price">${formatMoney(product.purchase_price)}<span class="cur">ج.م</span></td>`
      : '<td class="price-cell muted-price">—</td>';

    return `
      <tr class="${quantity <= minQuantity ? 'low-stock' : ''}">
        <td>
          <span class="product-name" title="${name}">${name}</span>
          <span class="product-serial">${icon('barcode')} ${serial}</span>
        </td>
        <td class="price-cell">${formatMoney(product.price)}<span class="cur">ج.م</span></td>
        <td class="price-cell">${formatMoney(product.wholesale_price)}<span class="cur">ج.م</span></td>
        ${purchasePrice}
        <td><span class="stock-badge ${stockClass}">${formatInt(quantity)}</span></td>
        <td>${category ? `<span class="category-chip" title="${escapeHtml(category)}">${escapeHtml(category)}</span>` : '<span class="category-chip empty">بدون فئة</span>'}</td>
        <td>
          <div class="row-actions">
            <button type="button" class="icon-btn" onclick="printBarcodeStickerUI(${id})" title="طباعة باركود" aria-label="طباعة باركود">
              ${icon('printer')}
            </button>
            <button type="button" class="icon-btn" onclick="editProduct(${id})" title="تعديل" aria-label="تعديل">
              ${icon('pencil')}
            </button>
            <button type="button" class="icon-btn danger" onclick="deleteProduct(${id})" title="حذف" aria-label="حذف">
              ${icon('trash')}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ✅ عرض المنتجات المفلترة (متوافق مع الاستدعاءات القديمة)
function renderFilteredProducts(filteredProducts) {
  renderProductRows(filteredProducts);
  updateResultsCount(filteredProducts.length);
}

// ✅ عرض تحذير لو في مخزون قليل
function checkLowStock() {
  const lowStockProducts = products.filter(isLowStock);
  const alert = document.getElementById('lowStockAlert');
  const alertText = document.getElementById('lowStockAlertText');
  const badgeCount = document.getElementById('lowStockCount');

  if (alertText) {
    alertText.textContent = lowStockMessage(lowStockProducts.length);
  }

  if (alert) {
    alert.classList.toggle('hidden', lowStockProducts.length === 0);
  }

  if (badgeCount) {
    badgeCount.textContent = formatInt(lowStockProducts.length);
  }

  const notificationBadge = document.getElementById('notificationBadge');
  if (notificationBadge) {
    if (lowStockProducts.length > 0) {
      notificationBadge.textContent = lowStockProducts.length;
      notificationBadge.style.display = 'inline-block';
    } else {
      notificationBadge.style.display = 'none';
    }
  }
}

// ✅ إضافة أو تحديث منتج
async function handleProductSubmit(e) {
  e.preventDefault();

  let serialNumber = document.getElementById('serialNumber').value.trim();
  if (!serialNumber) {
    let isUnique = false;
    while (!isUnique) {
      serialNumber = Math.floor(100000 + Math.random() * 900000).toString();
      isUnique = !products.some(p => p.serial_number === serialNumber);
    }
  }

  const name = document.getElementById('productName').value.trim();
  const price = parseFloat(document.getElementById('price').value);
  const wholesalePrice = parseFloat(document.getElementById('wholesalePrice').value);
  const purchasePrice = parseFloat(document.getElementById('purchasePrice').value);
  const quantity = parseInt(document.getElementById('quantity').value, 10);
  const minQuantity = parseInt(document.getElementById('minQuantity').value, 10);

  if (!name || [price, wholesalePrice, purchasePrice, quantity, minQuantity].some(v => Number.isNaN(v))) {
    showNotification('يرجى إكمال جميع الحقول المطلوبة بأرقام صحيحة', 'error');
    return;
  }

  const product = {
    serial_number: serialNumber,
    name,
    price,
    wholesale_price: wholesalePrice,
    purchase_price: purchasePrice,
    quantity,
    min_quantity: minQuantity,
    category: document.getElementById('category').value.trim()
  };

  try {
    let saved = false;

    if (editingProductId) {
      product.id = editingProductId;
      const result = await ipcRenderer.invoke('update-product', product);
      saved = Boolean(result && result.success);
      if (saved) {
        showNotification('تم تحديث المنتج بنجاح', 'success');
      } else {
        showNotification('فشل في تحديث المنتج', 'error');
      }
    } else {
      const result = await ipcRenderer.invoke('add-product', product);
      saved = Boolean(result && result.success);
      if (saved) {
        showNotification('تم إضافة المنتج بنجاح', 'success');
      } else {
        showNotification('فشل في إضافة المنتج', 'error');
      }
    }

    if (saved) {
      document.getElementById('productForm').reset();
      editingProductId = null;
      setFormMode('add');
      await loadProducts();
    }
  } catch (err) {
    showNotification('خطأ: ' + (err.error || err.message || 'تعذر حفظ المنتج'), 'error');
  }
}

// ✅ تعبئة النموذج للتعديل
function editProduct(id) {
  const product = products.find(p => p.id === id);
  if (product) {
    document.getElementById('editProductId').value = product.id;
    document.getElementById('editSerialNumber').value = product.serial_number || '';
    document.getElementById('editProductName').value = product.name || '';
    document.getElementById('editPrice').value = product.price ?? '';
    document.getElementById('editWholesalePrice').value = product.wholesale_price ?? '';
    document.getElementById('editPurchasePrice').value = product.purchase_price ?? '';
    document.getElementById('editQuantity').value = product.quantity ?? '';
    document.getElementById('editMinQuantity').value = product.min_quantity ?? '';
    document.getElementById('editCategory').value = product.category || '';

    document.getElementById('editModal').classList.remove('hidden');
  }
}

function closeEditModal() {
  document.getElementById('editModal').classList.add('hidden');
}

async function handleEditProductSubmit(e) {
  e.preventDefault();

  let serialNumber = document.getElementById('editSerialNumber').value.trim();
  if (!serialNumber) {
    let isUnique = false;
    while (!isUnique) {
      serialNumber = Math.floor(100000 + Math.random() * 900000).toString();
      isUnique = !products.some(p => p.serial_number === serialNumber);
    }
  }

  const product = {
    id: parseInt(document.getElementById('editProductId').value, 10),
    serial_number: serialNumber,
    name: document.getElementById('editProductName').value.trim(),
    price: parseFloat(document.getElementById('editPrice').value),
    wholesale_price: parseFloat(document.getElementById('editWholesalePrice').value),
    purchase_price: parseFloat(document.getElementById('editPurchasePrice').value),
    quantity: parseInt(document.getElementById('editQuantity').value, 10),
    min_quantity: parseInt(document.getElementById('editMinQuantity').value, 10),
    category: document.getElementById('editCategory').value.trim()
  };

  if (!product.name || [product.price, product.wholesale_price, product.purchase_price, product.quantity, product.min_quantity].some(v => Number.isNaN(v))) {
    showNotification('يرجى إكمال جميع الحقول بأرقام صحيحة', 'error');
    return;
  }

  try {
    const result = await ipcRenderer.invoke('update-product', product);
    if (result.success) {
      closeEditModal();
      await loadProducts();
      showNotification('تم تحديث المنتج بنجاح', 'success');
    } else {
      showNotification('فشل في تحديث المنتج', 'error');
    }
  } catch (err) {
    showNotification('خطأ: ' + (err.message || 'تعذر تحديث المنتج'), 'error');
  }
}

// ✅ حذف منتج بكلمة سر واسم المنتج
async function deleteProduct(id) {
  const product = products.find(p => p.id === id);
  if (!product) return;

  const name = product.name || '';
  const result = await appSecureDelete(
    `أنت على وشك حذف المنتج <strong>"${escapeHtml(name)}"</strong>.<br>الرجاء إدخال اسم المنتج وكلمة مرور الأدمن للتأكيد:`,
    'تأمين حذف المنتج',
    { extra: 'اسم المنتج', password: 'كلمة مرور الأدمن' }
  );

  if (!result) return;

  if (result.extra !== name) {
    showNotification('اسم المنتج غير متطابق', 'error');
    return;
  }

  try {
    const deleteResult = await ipcRenderer.invoke('secure-delete-product', { id, password: result.password });
    if (deleteResult.success) {
      showNotification('تم حذف المنتج بنجاح', 'success');
      await loadProducts();
    } else {
      showNotification('فشل: ' + deleteResult.error, 'error');
    }
  } catch (error) {
    showNotification('خطأ: ' + error.message, 'error');
  }
}

// ✅ تحميل صفحة جديدة
function loadPage(page) {
  ipcRenderer.send('load-page', page);
}

// إشعار عام بأيقونة حسب النوع
function showNotification(message, type = "info") {
  const notification = document.getElementById('globalNotification');
  if (!notification) return;

  const iconName = {
    success: 'check',
    error: 'alert-circle',
    warning: 'alert',
    info: 'info'
  }[type] || 'info';

  notification.className = `alert app-toast ${type}`;
  notification.innerHTML = `<span class="toast-icon">${icon(iconName)}</span><span class="toast-text"></span>`;
  notification.querySelector('.toast-text').textContent = String(message ?? '');
  notification.style.display = 'flex';

  clearTimeout(showNotification._timer);
  showNotification._timer = setTimeout(() => {
    notification.style.display = 'none';
  }, 3200);
}

// ✅ طباعة باركود كاستيكر
function printBarcodeStickerUI(productId) {
  const product = products.find(p => p.id == productId);
  if (!product) return;

  if (typeof printBarcodeSticker === 'function') {
    printBarcodeSticker(product);
  } else {
    console.error('printBarcodeSticker function not found');
  }
}

// Auto-fill بيانات المنتج من السيريال نمبر
async function autoFillProductFromSerial(serialNumber) {
  try {
    const product = await ipcRenderer.invoke('get-product-by-serial', serialNumber);

    if (product) {
      const nameInput = document.getElementById('productName');
      const priceInput = document.getElementById('price');
      const wholesalePriceInput = document.getElementById('wholesalePrice');
      const purchasePriceInput = document.getElementById('purchasePrice');
      const quantityInput = document.getElementById('quantity');
      const minQuantityInput = document.getElementById('minQuantity');
      const categoryInput = document.getElementById('category');

      if (nameInput) nameInput.value = product.name || '';
      if (priceInput) priceInput.value = product.price || 0;
      if (wholesalePriceInput) wholesalePriceInput.value = product.wholesale_price || 0;
      if (purchasePriceInput) purchasePriceInput.value = product.purchase_price || 0;
      if (quantityInput) quantityInput.value = product.quantity || 1;
      if (minQuantityInput) minQuantityInput.value = product.min_quantity || 1;
      if (categoryInput) categoryInput.value = product.category || '';

      editingProductId = null;
      setFormMode('add');

      const nameField = document.getElementById('productName');
      if (nameField) {
        nameField.style.backgroundColor = '#dcfce7';
        setTimeout(() => {
          nameField.style.backgroundColor = '';
        }, 1000);
      }
    }
  } catch (error) {
    console.error('Error auto-filling product from serial:', error);
  }
}

// ملء النموذج ببيانات المنتج
function fillProductForm(product) {
  if (!product) return;

  const serialInput = document.getElementById('serialNumber');
  const nameInput = document.getElementById('productName');
  const priceInput = document.getElementById('price');
  const wholesalePriceInput = document.getElementById('wholesalePrice');
  const purchasePriceInput = document.getElementById('purchasePrice');
  const quantityInput = document.getElementById('quantity');
  const minQuantityInput = document.getElementById('minQuantity');
  const categoryInput = document.getElementById('category');

  if (serialInput) serialInput.value = product.serial_number || '';
  if (nameInput) nameInput.value = product.name || '';
  if (priceInput) priceInput.value = product.price || 0;
  if (wholesalePriceInput) wholesalePriceInput.value = product.wholesale_price || 0;
  if (purchasePriceInput) purchasePriceInput.value = product.purchase_price || 0;
  if (quantityInput) quantityInput.value = product.quantity || 1;
  if (minQuantityInput) minQuantityInput.value = product.min_quantity || 1;
  if (categoryInput) categoryInput.value = product.category || '';

  editingProductId = null;
  setFormMode('add');
}

// ✅ وظيفة تحديث شارة التنبيهات
async function updateNotificationBadge() {
  try {
    const lowStockProducts = await ipcRenderer.invoke('get-low-stock-products');
    const badge = document.getElementById('notificationBadge');
    if (badge) {
      if (Array.isArray(lowStockProducts) && lowStockProducts.length > 0) {
        badge.textContent = lowStockProducts.length;
        badge.style.display = 'inline-block';
      } else {
        badge.style.display = 'none';
      }
    }
  } catch (err) {
    console.error('Error updating badge:', err);
  }
}

// إعداد حالة الاتصال
function setupConnectionStatus() {
  let connectionStatus = document.getElementById('connection-status');
  if (!connectionStatus) {
    connectionStatus = document.createElement('div');
    connectionStatus.id = 'connection-status';
    connectionStatus.className = 'connection-status';
    document.body.appendChild(connectionStatus);
  }

  ipcRenderer.on('connection-status', (event, { online }) => {
    if (connectionStatus) {
      if (online) {
        connectionStatus.textContent = 'متصل';
        connectionStatus.className = 'connection-status online';
      } else {
        connectionStatus.textContent = 'غير متصل';
        connectionStatus.className = 'connection-status offline';
      }
    }
  });
}

