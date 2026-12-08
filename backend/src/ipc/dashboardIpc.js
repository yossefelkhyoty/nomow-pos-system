// backend/src/ipc/dashboardIpc.js
// لوحة التحكم: تعرض حركة المبيعات والمدفوعات والمنتجات فقط.
// لا يتم حساب "صافي ربح" أو "صافي درج" هنا لأن تكلفة المنتجات متغيرة
// والكاش يُدار في كشف الدرج اليومي بالصفحة الرئيسية.

const { ipcMain } = require('electron');

function localDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(dateStr, days) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  date.setDate(date.getDate() + days);
  return localDateString(date);
}

function productStatus(quantity, minQuantity) {
  const qty = Number(quantity) || 0;
  const min = Number(minQuantity) || 0;
  if (qty <= 0) return 'نفد';
  if (qty <= min) return 'منخفض';
  return 'متوفر';
}

function emptyStats() {
  return {
    totalProducts: 0,
    lowStockProducts: 0,
    totalCustomers: 0,
    totalSales: 0,
    totalReturns: 0,
    totalPaid: 0,
    walletPaid: 0,
    cashPaid: 0,
    outstanding: 0,
    totalQuantity: 0,
    salesCount: 0,
    paymentsCount: 0,
    avgSale: 0,
    topProducts: [],
    leastProducts: [],
    productsSales: [],
    recentPayments: [],
    lowStockList: [],
    dailySales: []
  };
}

function registerDashboardIpc({ db }) {
  ipcMain.handle('get-dashboard-data', async (event, { startDate, endDate } = {}) => {
    try {
      const stats = emptyStats();
      const hasRange = Boolean(startDate && endDate);
      const periodParams = hasRange ? [startDate, endDate] : [];
      const dateClause = (column) => (hasRange ? ` AND ${column} BETWEEN ? AND ?` : '');

      // 1) إحصائيات سريعة
      const prodRow = await db.get('SELECT COUNT(*) as count FROM products WHERE is_deleted = 0');
      stats.totalProducts = prodRow?.count || 0;

      const lowStockRow = await db.get(
        'SELECT COUNT(*) as count FROM products WHERE is_deleted = 0 AND quantity <= min_quantity'
      );
      stats.lowStockProducts = lowStockRow?.count || 0;

      const custRow = await db.get('SELECT COUNT(*) as count FROM customers WHERE is_deleted = 0');
      stats.totalCustomers = custRow?.count || 0;

      // 2) مبيعات العملاء (صافي بعد المرتجعات)
      const salesRow = await db.get(
        `SELECT IFNULL(SUM(total), 0) as revenue,
                IFNULL(SUM(quantity), 0) as qty,
                COUNT(*) as count
         FROM customer_transactions
         WHERE is_deleted = 0 AND type = 'sale'${dateClause('date')}`,
        periodParams
      );
      const returnsRow = await db.get(
        `SELECT IFNULL(SUM(total), 0) as revenue,
                IFNULL(SUM(quantity), 0) as qty,
                COUNT(*) as count
         FROM customer_transactions
         WHERE is_deleted = 0 AND type = 'return'${dateClause('date')}`,
        periodParams
      );

      const saleRevenue = Number(salesRow?.revenue) || 0;
      const returnRevenue = Number(returnsRow?.revenue) || 0; // سالب لأن المرتجع يُخزن بقيمة سالبة
      const saleQty = Number(salesRow?.qty) || 0;
      const returnQty = Number(returnsRow?.qty) || 0;

      stats.totalSales = saleRevenue + returnRevenue;
      stats.totalReturns = Math.abs(returnRevenue);
      stats.totalQuantity = saleQty - returnQty;
      stats.salesCount = salesRow?.count || 0;
      stats.avgSale = stats.salesCount > 0 ? saleRevenue / stats.salesCount : 0;

      // 3) مدفوعات العملاء (محفظة / نقدي)
      const paymentsRow = await db.get(
        `SELECT IFNULL(SUM(amount), 0) as total,
                COUNT(*) as count,
                IFNULL(SUM(CASE WHEN payment_method = 'wallet' THEN amount ELSE 0 END), 0) as wallet,
                IFNULL(SUM(CASE WHEN payment_method = 'cash' THEN amount ELSE 0 END), 0) as cash
         FROM payments
         WHERE is_deleted = 0${dateClause('date')}`,
        periodParams
      );

      stats.totalPaid = Number(paymentsRow?.total) || 0;
      stats.walletPaid = Number(paymentsRow?.wallet) || 0;
      stats.cashPaid = Number(paymentsRow?.cash) || 0;
      stats.paymentsCount = paymentsRow?.count || 0;

      // 4) إجمالي مستحقات العملاء (كل الفترات وليس الفترة المحددة)
      const outstandingRow = await db.get(
        `SELECT
           (SELECT IFNULL(SUM(total), 0) FROM customer_transactions WHERE is_deleted = 0)
           -
           (SELECT IFNULL(SUM(amount), 0) FROM payments WHERE is_deleted = 0) as outstanding`
      );
      stats.outstanding = Number(outstandingRow?.outstanding) || 0;

      // 5) أداء المنتجات: استعلامات مجمعة (بدون N+1)
      const salesAgg = await db.all(
        `SELECT product_id, SUM(quantity) as qty, SUM(total) as revenue
         FROM customer_transactions
         WHERE is_deleted = 0 AND type = 'sale'${dateClause('date')}
         GROUP BY product_id`,
        periodParams
      );
      const salesMap = new Map();
      salesAgg.forEach((row) => {
        salesMap.set(row.product_id, {
          qty: Number(row.qty) || 0,
          revenue: Number(row.revenue) || 0
        });
      });

      const returnsAgg = await db.all(
        `SELECT product_id, SUM(quantity) as qty, SUM(total) as revenue
         FROM customer_transactions
         WHERE is_deleted = 0 AND type = 'return'${dateClause('date')}
         GROUP BY product_id`,
        periodParams
      );
      const returnsMap = new Map();
      returnsAgg.forEach((row) => {
        returnsMap.set(row.product_id, {
          qty: Number(row.qty) || 0,
          revenue: Number(row.revenue) || 0
        });
      });

      // مبيعات الصفحة الرئيسية: تُقرأ مرة واحدة ثم تُطابق بالسيريال في الذاكرة
      // بدلاً من تنفيذ استعلام لكل منتج (كان السبب في بطء الداشبورد).
      const mainSalesRows = await db.all(
        `SELECT notes, account FROM transactions
         WHERE is_deleted = 0 AND notes LIKE '%سيريال:%'${dateClause('date')}`,
        periodParams
      );
      const mainSalesMap = new Map();
      for (const row of mainSalesRows) {
        const match = String(row.notes || '').match(/سيريال:\s*([^\s|,]+)/);
        if (!match) continue;
        const serial = match[1].trim();
        if (!serial) continue;
        const current = mainSalesMap.get(serial) || { qty: 0, revenue: 0 };
        current.qty += 1;
        current.revenue += Number(row.account) || 0;
        mainSalesMap.set(serial, current);
      }

      const products = await db.all(
        `SELECT id, name, serial_number, price, wholesale_price, purchase_price,
                quantity, min_quantity, category
         FROM products
         WHERE is_deleted = 0
         ORDER BY name ASC`
      );

      const productPerformance = products.map((product) => {
        const customerSale = salesMap.get(product.id) || { qty: 0, revenue: 0 };
        const customerReturn = returnsMap.get(product.id) || { qty: 0, revenue: 0 };
        const mainSale = product.serial_number ? mainSalesMap.get(product.serial_number) : null;

        const customerQty = customerSale.qty - customerReturn.qty;
        const mainQty = mainSale ? mainSale.qty : 0;
        const totalQuantity = customerQty + mainQty;
        const totalRevenue = customerSale.revenue + customerReturn.revenue + (mainSale ? mainSale.revenue : 0);

        return {
          product_id: product.id,
          name: product.name,
          serial_number: product.serial_number,
          category: product.category || '',
          stock: Number(product.quantity) || 0,
          minQuantity: Number(product.min_quantity) || 0,
          sellingPrice: Number(product.price) || 0,
          wholesalePrice: Number(product.wholesale_price) || 0,
          customerQuantity: customerQty,
          mainQuantity: mainQty,
          totalQuantity,
          totalRevenue,
          status: productStatus(product.quantity, product.min_quantity)
        };
      });

      stats.topProducts = productPerformance
        .filter((product) => product.totalQuantity > 0)
        .sort((a, b) => b.totalQuantity - a.totalQuantity || b.totalRevenue - a.totalRevenue)
        .slice(0, 5);

      // المنتجات التي لم تُبع تظهر أيضاً في "الأقل مبيعاً" بكمية صفر
      stats.leastProducts = [...productPerformance]
        .sort((a, b) => a.totalQuantity - b.totalQuantity || a.name.localeCompare(b.name, 'ar'))
        .slice(0, 5);

      stats.productsSales = productPerformance
        .filter((product) => product.totalQuantity !== 0 || product.totalRevenue !== 0)
        .sort((a, b) => b.totalQuantity - a.totalQuantity || b.totalRevenue - a.totalRevenue);

      // 6) آخر المدفوعات
      stats.recentPayments = await db.all(
        `SELECT p.id, p.amount, p.payment_method, p.date, p.time, p.notes,
                c.name as customer_name
         FROM payments p
         LEFT JOIN customers c ON c.id = p.customer_id
         WHERE p.is_deleted = 0${dateClause('p.date')}
         ORDER BY p.date DESC, p.time DESC, p.id DESC
         LIMIT 8`,
        periodParams
      );

      // 7) المنتجات منخفضة المخزون
      stats.lowStockList = await db.all(
        `SELECT id, name, serial_number, quantity, min_quantity, category
         FROM products
         WHERE is_deleted = 0 AND quantity <= min_quantity
         ORDER BY quantity ASC
         LIMIT 10`
      );

      // 8) مبيعات آخر 14 يوماً (للرسم البياني)
      const today = localDateString();
      let anchor = today;
      if (hasRange && endDate && endDate < today) anchor = endDate;

      let dailyRows = await db.all(
        `SELECT date, IFNULL(SUM(total), 0) as total
         FROM customer_transactions
         WHERE is_deleted = 0 AND type IN ('sale', 'return')
           AND date BETWEEN ? AND ?
         GROUP BY date`,
        [addDays(anchor, -13), anchor]
      );

      // لو آخر 14 يوماً بلا حركة (بيانات قديمة أو فترة "الكل")،
      // نثبّت الرسم على آخر يوم فيه حركة حتى لا يظهر فارغاً.
      if (dailyRows.length === 0) {
        const latestRow = await db.get(
          `SELECT MAX(date) as latest
           FROM customer_transactions
           WHERE is_deleted = 0 AND type IN ('sale', 'return')
             ${hasRange ? 'AND date BETWEEN ? AND ?' : ''}`,
          hasRange ? [startDate, endDate] : []
        );
        if (latestRow?.latest && latestRow.latest < anchor) {
          anchor = latestRow.latest;
          dailyRows = await db.all(
            `SELECT date, IFNULL(SUM(total), 0) as total
             FROM customer_transactions
             WHERE is_deleted = 0 AND type IN ('sale', 'return')
               AND date BETWEEN ? AND ?
             GROUP BY date`,
            [addDays(anchor, -13), anchor]
          );
        }
      }

      const dailyMap = new Map(dailyRows.map((row) => [row.date, Number(row.total) || 0]));
      stats.dailySales = [];
      for (let i = 13; i >= 0; i--) {
        const date = addDays(anchor, -i);
        stats.dailySales.push({ date, total: dailyMap.get(date) || 0 });
      }

      return stats;
    } catch (err) {
      console.error('Dashboard Error:', err);
      return emptyStats();
    }
  });

  ipcMain.handle('get-product-dashboard-details', async (event, { productId, startDate, endDate } = {}) => {
    try {
      const product = await db.get('SELECT * FROM products WHERE id = ?', [productId]);
      if (!product) return null;

      const hasRange = Boolean(startDate && endDate);
      const periodParams = hasRange ? [startDate, endDate] : [];
      const dateClause = (column) => (hasRange ? ` AND ${column} BETWEEN ? AND ?` : '');

      const customerSales = await db.get(
        `SELECT IFNULL(SUM(quantity), 0) as qty,
                IFNULL(SUM(total), 0) as revenue,
                COUNT(*) as count
         FROM customer_transactions
         WHERE product_id = ? AND type = 'sale' AND is_deleted = 0${dateClause('date')}`,
        [productId, ...periodParams]
      );

      const customerReturns = await db.get(
        `SELECT IFNULL(SUM(quantity), 0) as qty,
                IFNULL(SUM(total), 0) as revenue,
                COUNT(*) as count
         FROM customer_transactions
         WHERE product_id = ? AND type = 'return' AND is_deleted = 0${dateClause('date')}`,
        [productId, ...periodParams]
      );

      let mainSales = { count: 0, revenue: 0 };
      if (product.serial_number) {
        mainSales = await db.get(
          `SELECT COUNT(*) as count, IFNULL(SUM(account), 0) as revenue
           FROM transactions
           WHERE notes LIKE ? AND is_deleted = 0${dateClause('date')}`,
          [`%${product.serial_number}%`, ...periodParams]
        );
      }

      const customerQty = (Number(customerSales?.qty) || 0) - (Number(customerReturns?.qty) || 0);
      const mainQty = Number(mainSales?.count) || 0;
      const totalQuantity = customerQty + mainQty;
      const totalRevenue =
        (Number(customerSales?.revenue) || 0) +
        (Number(customerReturns?.revenue) || 0) +
        (Number(mainSales?.revenue) || 0);

      return {
        product: {
          id: product.id,
          name: product.name,
          serial_number: product.serial_number,
          category: product.category || '',
          quantity: Number(product.quantity) || 0,
          min_quantity: Number(product.min_quantity) || 0,
          price: Number(product.price) || 0,
          wholesale_price: Number(product.wholesale_price) || 0,
          status: productStatus(product.quantity, product.min_quantity)
        },
        quantityFromCustomers: customerQty,
        quantityFromMain: mainQty,
        totalQuantity,
        totalRevenue,
        customerSaleQty: Number(customerSales?.qty) || 0,
        customerReturnQty: Number(customerReturns?.qty) || 0,
        customerReturnsTotal: Math.abs(Number(customerReturns?.revenue) || 0),
        saleCount: customerSales?.count || 0,
        returnCount: customerReturns?.count || 0
      };
    } catch (err) {
      console.error('Product Details Error:', err);
      return null;
    }
  });
}

module.exports = registerDashboardIpc;
