// backend/src/services/backup.js
const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const cron = require('node-cron');
const { dbPath } = require('../config/env');

class BackupManager {
  constructor(db) {
    this.db = db;
    this.backupDir = path.join(app.getPath('userData'), 'backups');
    this.autoBackupTask = null;

    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
      console.log('📁 Created backup directory:', this.backupDir);
    }
  }

  // عمل نسخة احتياطية متسقة باستخدام VACUUM INTO
  async performBackup() {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFile = path.join(this.backupDir, `backup-${timestamp}.db`);

      // VACUUM INTO ينتج نسخة متسقة حتى مع وجود WAL، بعكس نسخ الملف مباشرة
      await fs.promises.rm(backupFile, { force: true });
      const escapedPath = backupFile.replace(/'/g, "''");
      if (this.db) {
        await this.db.run(`VACUUM INTO '${escapedPath}'`);
      } else {
        await fs.promises.copyFile(dbPath, backupFile);
      }

      console.log('✅ Backup created successfully:', backupFile);

      // الاحتفاظ بآخر 30 نسخة فقط
      try {
        const files = (await fs.promises.readdir(this.backupDir))
          .filter((name) => name.startsWith('backup-') && name.endsWith('.db'))
          .sort();

        const toDelete = files.slice(0, Math.max(0, files.length - 30));
        for (const name of toDelete) {
          await fs.promises.rm(path.join(this.backupDir, name), { force: true });
        }
      } catch (_) {
        // تنظيف النسخ القديمة ليس حرجاً
      }

      return backupFile;
    } catch (err) {
      console.error('❌ Error creating backup:', err);
      throw err;
    }
  }

  // استعادة نسخة احتياطية (تُغلق قاعدة البيانات أولاً لتجنب التلف)
  async restoreBackup(filePath) {
    try {
      if (!filePath || !fs.existsSync(filePath)) {
        throw new Error('ملف النسخة الاحتياطية غير موجود');
      }

      if (this.db) {
        try {
          await this.db.close();
        } catch (_) {
          // قد تكون القاعدة مغلقة بالفعل
        }
      }

      await fs.promises.rm(`${dbPath}-wal`, { force: true });
      await fs.promises.rm(`${dbPath}-shm`, { force: true });
      await fs.promises.copyFile(filePath, dbPath);

      console.log('✅ Backup restored successfully from:', filePath);
      return true;
    } catch (err) {
      console.error('❌ Error restoring backup:', err);
      throw err;
    }
  }

  // بدء النسخ الاحتياطي التلقائي (منتصف كل ليلة)
  startAutoBackup() {
    if (this.autoBackupTask) {
      console.log('Auto backup already scheduled');
      return;
    }

    this.autoBackupTask = cron.schedule('0 0 * * *', async () => {
      console.log('⏰ Running automatic daily backup...');
      try {
        await this.performBackup();
      } catch (err) {
        console.error('Failed auto backup:', err);
      }
    });

    console.log('⏰ Auto backup scheduled daily at midnight');
  }
}

module.exports = BackupManager;

