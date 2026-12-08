// backend/src/ipc/backupIpc.js
const { ipcMain, dialog, app } = require('electron');
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');
const { dbPath } = require('../config/env');

function localDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function openReadOnly(filePath) {
  return new Promise((resolve, reject) => {
    const backupDb = new sqlite3.Database(filePath, sqlite3.OPEN_READONLY, (err) => {
      if (err) reject(err);
      else resolve(backupDb);
    });
  });
}

function validateBackupFile(filePath) {
  return new Promise(async (resolve) => {
    let backupDb = null;
    try {
      backupDb = await openReadOnly(filePath);
      backupDb.all("SELECT name FROM sqlite_master WHERE type = 'table'", (err, rows) => {
        if (err) {
          backupDb.close();
          return resolve({ success: false, error: 'الملف ليس قاعدة بيانات صالحة' });
        }
        const tables = new Set((rows || []).map((row) => row.name));
        const required = ['products', 'customers', 'customer_transactions', 'payments'];
        const missing = required.filter((table) => !tables.has(table));
        backupDb.close();
        if (missing.length > 0) {
          return resolve({
            success: false,
            error: `النسخة الاحتياطية لا تحتوي على الجداول المطلوبة: ${missing.join(', ')}`
          });
        }
        resolve({ success: true });
      });
    } catch (err) {
      if (backupDb) backupDb.close();
      resolve({ success: false, error: err.message });
    }
  });
}

function registerBackupIpc({ db, syncManager, getMainWindow }) {
  // اختيار ملف النسخة الاحتياطية
  ipcMain.handle('select-backup-file', async () => {
    const mainWindow = getMainWindow();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'اختر ملف النسخة الاحتياطية',
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
      properties: ['openFile']
    });
    return result.canceled ? null : result.filePaths[0];
  });

  // قراءة العملاء من النسخة الاحتياطية
  ipcMain.handle('get-customers-from-backup', async (event, filePath) => {
    return new Promise((resolve) => {
      const backupDb = new sqlite3.Database(filePath, sqlite3.OPEN_READONLY, (err) => {
        if (err) {
          console.error('Error opening backup DB:', err);
          return resolve({ success: false, error: 'فشل فتح ملف النسخة الاحتياطية' });
        }

        backupDb.all('SELECT id, name, phone, date FROM customers WHERE is_deleted = 0', (err, rows) => {
          backupDb.close();
          if (err) {
            console.error('Error reading customers from backup:', err);
            resolve({ success: false, error: 'فشل قراءة العملاء من النسخة الاحتياطية' });
          } else {
            resolve({ success: true, customers: rows || [] });
          }
        });
      });
    });
  });

  // تنفيذ دمج عميل من النسخة الاحتياطية
  ipcMain.handle('execute-customer-merge', async (event, { backupPath, sourceCustomerId }) => {
    return new Promise((resolve) => {
      const backupDb = new sqlite3.Database(backupPath, sqlite3.OPEN_READONLY, async (err) => {
        if (err) return resolve({ success: false, error: 'فشل فتح النسخة الاحتياطية' });

        try {
          // 1. جلب بيانات العميل من النسخة
          const customer = await new Promise((r) =>
            backupDb.get('SELECT * FROM customers WHERE id = ?', [sourceCustomerId], (err, row) => r(row))
          );
          if (!customer) throw new Error('العميل غير موجود في النسخة الاحتياطية');

          // 2. التحقق إذا كان العميل موجوداً حالياً بالاسم
          let targetCustomerId;
          const existing = await db.get('SELECT id FROM customers WHERE name = ?', [customer.name]);
          const now = new Date().toISOString();

          if (existing) {
            targetCustomerId = existing.id;

            // مسح أي حذف معلق للعميل في الطابور
            await db.run(
              `DELETE FROM offline_sync_queue WHERE table_name = 'customers' AND (record_data LIKE ? OR record_data LIKE ?)`,
              [`%\"id\":${targetCustomerId},%`, `%\"id\":${targetCustomerId}}%`]
            );

            await db.run('UPDATE customers SET is_deleted = 0, last_modified = ? WHERE id = ?', [now, targetCustomerId]);

            const updatedCustomer = await db.get('SELECT * FROM customers WHERE id = ?', [targetCustomerId]);
            if (updatedCustomer) {
              await syncManager.addToSyncQueue('customers', updatedCustomer, 'insert');
            }
          } else {
            const res = await db.run(
              `INSERT INTO customers (name, phone, amount_due, date, notes, last_modified) VALUES (?, ?, ?, ?, ?, ?)`,
              [customer.name, customer.phone, customer.amount_due, customer.date, customer.notes, now]
            );
            targetCustomerId = res.id;

            const newCustomer = await db.get('SELECT * FROM customers WHERE id = ?', [targetCustomerId]);
            if (newCustomer) {
              await syncManager.addToSyncQueue('customers', newCustomer, 'insert');
            }
          }

          // 3. دمج المعاملات
          const transactions = await new Promise((r) =>
            backupDb.all('SELECT * FROM customer_transactions WHERE customer_id = ?', [sourceCustomerId], (err, rows) => r(rows || []))
          );
          for (const trx of transactions) {
            let existingTrx = await db.get(
              'SELECT id FROM customer_transactions WHERE customer_id = ? AND date = ? AND item = ? AND total = ?',
              [targetCustomerId, trx.date, trx.item, trx.total]
            );

            let localTrxId;
            if (!existingTrx) {
              const res = await db.run(
                `INSERT INTO customer_transactions (customer_id, date, time, item, price, quantity, total, type, product_id, notes, last_modified) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [targetCustomerId, trx.date, trx.time || null, trx.item, trx.price, trx.quantity, trx.total, trx.type, trx.product_id, trx.notes, now]
              );
              localTrxId = res.id;
            } else {
              localTrxId = existingTrx.id;
            }

            if (localTrxId) {
              await syncManager.addToSyncQueue('customer_transactions', {
                ...trx,
                id: localTrxId,
                customer_id: targetCustomerId,
                last_modified: now
              }, 'insert');
            }
          }

          // 4. دمج المدفوعات
          const payments = await new Promise((r) =>
            backupDb.all('SELECT * FROM payments WHERE customer_id = ?', [sourceCustomerId], (err, rows) => r(rows || []))
          );
          for (const pay of payments) {
            let existingPay = await db.get(
              'SELECT id FROM payments WHERE customer_id = ? AND date = ? AND amount = ?',
              [targetCustomerId, pay.date, pay.amount]
            );

            let localPayId;
            if (!existingPay) {
              const res = await db.run(
                `INSERT INTO payments (customer_id, amount, payment_method, date, time, notes, last_modified) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [targetCustomerId, pay.amount, pay.payment_method, pay.date, pay.time, pay.notes, now]
              );
              localPayId = res.id;
            } else {
              localPayId = existingPay.id;
            }

            if (localPayId) {
              await syncManager.addToSyncQueue('payments', {
                ...pay,
                id: localPayId,
                customer_id: targetCustomerId,
                last_modified: now
              }, 'insert');
            }
          }

          backupDb.close();
          resolve({ success: true, customerId: targetCustomerId });
        } catch (error) {
          console.error('Merge Error:', error);
          backupDb.close();
          resolve({ success: false, error: error.message });
        }
      });
    });
  });

  // ============================================================
  // تصدير / استعادة نسخة احتياطية كاملة + تصدير البيانات JSON
  // ============================================================

  // تصدير نسخة متسقة من قاعدة البيانات باستخدام VACUUM INTO
  ipcMain.handle('export-database-copy', async () => {
    const mainWindow = getMainWindow();
    const date = localDateString();
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'حفظ نسخة احتياطية من قاعدة البيانات',
      defaultPath: `nomow-backup-${date}.db`,
      filters: [{ name: 'SQLite Database', extensions: ['db'] }]
    });

    if (result.canceled || !result.filePath) {
      return { success: false, canceled: true };
    }

    try {
      // VACUUM INTO يفشل إذا كان الملف موجوداً
      await fs.promises.rm(result.filePath, { force: true });
      const escapedPath = result.filePath.replace(/'/g, "''");
      await db.run(`VACUUM INTO '${escapedPath}'`);
      return { success: true, path: result.filePath };
    } catch (err) {
      console.error('Export database error:', err);
      return { success: false, error: err.message };
    }
  });

  // تصدير كل البيانات بصيغة JSON (بدون كلمات المرور)
  ipcMain.handle('export-all-data-json', async () => {
    const mainWindow = getMainWindow();
    const date = localDateString();
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'تصدير كل البيانات',
      defaultPath: `nomow-data-${date}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });

    if (result.canceled || !result.filePath) {
      return { success: false, canceled: true };
    }

    try {
      const tables = ['products', 'customers', 'customer_transactions', 'payments', 'sales', 'transactions'];
      const data = {
        exported_at: new Date().toISOString(),
        application: 'Nomow POS',
        tables: {}
      };

      for (const table of tables) {
        try {
          data.tables[table] = await db.all(`SELECT * FROM ${table}`);
        } catch (tableErr) {
          // جدول غير موجود في نسخة قديمة — لا نوقف التصدير كله
          data.tables[table] = [];
        }
      }

      await fs.promises.writeFile(result.filePath, JSON.stringify(data, null, 2), 'utf8');
      return { success: true, path: result.filePath };
    } catch (err) {
      console.error('Export JSON error:', err);
      return { success: false, error: err.message };
    }
  });

  // استعادة نسخة احتياطية: تحقق ثم استبدال الملف وإعادة التشغيل
  ipcMain.handle('restore-database-backup', async (event, backupPath) => {
    const mainWindow = getMainWindow();
    try {
      if (!backupPath || !fs.existsSync(backupPath)) {
        return { success: false, error: 'ملف النسخة الاحتياطية غير موجود' };
      }

      if (path.resolve(backupPath) === path.resolve(dbPath)) {
        return { success: false, error: 'لا يمكن استعادة نفس قاعدة البيانات المفتوحة' };
      }

      const validation = await validateBackupFile(backupPath);
      if (!validation.success) return validation;

      const confirm = await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'تأكيد الاستعادة',
        message:
          'سيتم استبدال كل البيانات الحالية ببيانات النسخة الاحتياطية، ثم إعادة تشغيل البرنامج.\n\nهل تريد المتابعة؟',
        buttons: ['نعم، استعادة', 'إلغاء'],
        defaultId: 1,
        cancelId: 1
      });

      if (confirm.response !== 0) {
        return { success: false, canceled: true };
      }

      // نسخ احتياطي مؤقت أولاً حتى لا نلمس قاعدة البيانات الحالية قبل التأكد من النسخ
      const tempRestorePath = `${dbPath}.restore-tmp`;
      await fs.promises.rm(tempRestorePath, { force: true });
      await fs.promises.copyFile(backupPath, tempRestorePath);

      // إغلاق قاعدة البيانات قبل الاستبدال
      let dbClosed = false;
      try {
        await db.close();
        dbClosed = true;
      } catch (_) {
        // قد تكون مغلقة بالفعل
      }

      // إزالة ملفات WAL/SHM القديمة حتى لا تفسد النسخة المستعادة
      await fs.promises.rm(`${dbPath}-wal`, { force: true });
      await fs.promises.rm(`${dbPath}-shm`, { force: true });

      // استبدال الملف الرئيسي بالنسخة المؤقتة
      await fs.promises.rename(tempRestorePath, dbPath);

      app.relaunch();
      app.exit(0);
      return { success: true };
    } catch (err) {
      console.error('Restore database error:', err);
      // إذا أُغلقت القاعدة ثم فشلت الاستعادة، نعيد تشغيل البرنامج لتفادي تطبيق معطّل
      try {
        if (typeof dbClosed !== 'undefined' && dbClosed) {
          app.relaunch();
          app.exit(0);
        }
      } catch (_) {
        // تجاهل
      }
      return { success: false, error: err.message };
    }
  });
}

module.exports = registerBackupIpc;

