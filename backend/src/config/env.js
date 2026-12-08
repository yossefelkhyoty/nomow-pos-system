// backend/src/config/env.js
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '../../../.env'), quiet: true });

let electronApp = null;
try {
  // متاح فقط داخل عملية Electron الرئيسية
  electronApp = require('electron').app || null;
} catch (_) {
  electronApp = null;
}

// البحث عن ملف .env في أكثر من مكان حتى يمكن ضبط بيانات كل عميل
// دون إعادة بناء البرنامج (بيانات الاعتماد لا تُضمَّن داخل ملف التثبيت).
function loadExternalEnv() {
  const candidates = [];

  try {
    if (electronApp) {
      candidates.push(path.join(electronApp.getPath('userData'), '.env'));
    }
  } catch (_) {
    // تجاهل
  }

  try {
    if (process.resourcesPath) {
      candidates.push(path.join(process.resourcesPath, '.env'));
    }
  } catch (_) {
    // تجاهل
  }

  for (const envPath of candidates) {
    try {
      if (fs.existsSync(envPath)) {
        // لا يستبدل القيم الموجودة مسبقاً
        require('dotenv').config({ path: envPath, quiet: true });
      }
    } catch (_) {
      // تجاهل أخطاء قراءة ملف الإعدادات
    }
  }
}

loadExternalEnv();

function resolveDatabasePath() {
  try {
    if (electronApp && electronApp.isPackaged) {
      // بعد التثبيت لا يمكن الكتابة داخل app.asar
      return path.join(electronApp.getPath('userData'), 'pos_system.db');
    }
  } catch (_) {
    // تجاهل والرجوع لمسار التطوير
  }
  return path.join(__dirname, '../../../pos_system.db');
}

const config = {
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseKey: process.env.SUPABASE_KEY || '',
  supabaseAdminEmail: process.env.SUPABASE_ADMIN_EMAIL || '',
  supabaseAdminPassword: process.env.SUPABASE_ADMIN_PASSWORD || '',
  webPortalUrl: (process.env.WEB_PORTAL_URL || 'https://your-domain.vercel.app').replace(/\/+$/, ''),
  dbPath: resolveDatabasePath()
};

module.exports = config;
