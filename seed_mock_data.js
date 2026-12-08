// seed_mock_data.js
const sqlite3 = require('sqlite3').verbose();
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
require('dotenv').config();

const dbPath = 'pos_system.db';
const db = new sqlite3.Database(dbPath);

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = (supabaseUrl && supabaseKey) ? createClient(supabaseUrl, supabaseKey) : null;

function runQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) reject(err);
            else resolve(this);
        });
    });
}

function getAll(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

async function seedData() {
    console.log('🚀 بدء حقن البيانات التجريبية الغنية (نظام نُمو)...');

    // 1. تنظيف البيانات السابقة (لضمان كشوف متطابقة ونظيفة)
    await runQuery('DELETE FROM customer_transactions');
    await runQuery('DELETE FROM payments');
    await runQuery('DELETE FROM sales');
    await runQuery('DELETE FROM transactions');
    await runQuery('DELETE FROM customers');
    await runQuery('DELETE FROM products');
    await runQuery('DELETE FROM offline_sync_queue');

    console.log('🧹 تم تنظيف الجداول المحلية القديمة بنجاح.');

    // 2. إدخال المنتجات الواقعية
    const products = [
        {
            serial_number: 'IPH15PM-256',
            name: 'iPhone 15 Pro Max 256GB - تيتانيوم أزرق',
            price: 58500,
            wholesale_price: 56000,
            purchase_price: 53500,
            quantity: 4,
            min_quantity: 2,
            category: 'هواتف ذكية'
        },
        {
            serial_number: 'SAM-S24U-512',
            name: 'Samsung Galaxy S24 Ultra 512GB - رمادي تيتانيوم',
            price: 52000,
            wholesale_price: 49800,
            purchase_price: 47500,
            quantity: 3,
            min_quantity: 2,
            category: 'هواتف ذكية'
        },
        {
            serial_number: 'XMI-RN13P-256',
            name: 'Xiaomi Redmi Note 13 Pro 256GB - أسود منتصف الليل',
            price: 13800,
            wholesale_price: 12900,
            purchase_price: 12200,
            quantity: 12,
            min_quantity: 3,
            category: 'هواتف ذكية'
        },
        {
            serial_number: 'APP-APRO2-USBC',
            name: 'Apple AirPods Pro 2 (USB-C) - عازل ضوضاء نشط',
            price: 11200,
            wholesale_price: 10400,
            purchase_price: 9800,
            quantity: 8,
            min_quantity: 2,
            category: 'إكسسوارات وسماعات'
        },
        {
            serial_number: 'APP-W9-45M',
            name: 'Apple Watch Series 9 45mm - كحلي رياضي',
            price: 18500,
            wholesale_price: 17200,
            purchase_price: 16300,
            quantity: 5,
            min_quantity: 2,
            category: 'ساعات ذكية'
        },
        {
            serial_number: 'ANK-65W-GAN3',
            name: 'شاحن أنكر سريع Anker Nano II 65W GaN',
            price: 1450,
            wholesale_price: 1280,
            purchase_price: 1100,
            quantity: 20,
            min_quantity: 5,
            category: 'شواحن ووصلات'
        },
        {
            serial_number: 'APP-CBL-1M',
            name: 'كابل أبل أصلي Type-C إلى كابل سريع 1 متر',
            price: 650,
            wholesale_price: 550,
            purchase_price: 480,
            quantity: 35,
            min_quantity: 8,
            category: 'شواحن ووصلات'
        },
        {
            serial_number: 'ANK-PB20K-PD',
            name: 'باور بانك أنكر Anker 20,000mAh شحن فائق PD',
            price: 2100,
            wholesale_price: 1850,
            purchase_price: 1650,
            quantity: 15,
            min_quantity: 4,
            category: 'بنوك طاقة'
        },
        {
            serial_number: 'MAG-CSE-15P',
            name: 'جراب حماية MagSafe شفاف مضاد للصدمات iPhone 15 Pro',
            price: 350,
            wholesale_price: 280,
            purchase_price: 190,
            quantity: 40,
            min_quantity: 10,
            category: 'إكسسوارات وحماية'
        },
        {
            serial_number: 'SAM-CBL-45W',
            name: 'كابل شحن سامسونج فائق السرعة 45W 5A أصلي',
            price: 550,
            wholesale_price: 450,
            purchase_price: 380,
            quantity: 1, // منتج قارب على النفاد لتفعيل شارة التنبيهات
            min_quantity: 5,
            category: 'شواحن ووصلات'
        }
    ];

    const insertedProducts = [];
    for (const p of products) {
        const res = await runQuery(`
            INSERT INTO products (serial_number, name, price, wholesale_price, purchase_price, quantity, min_quantity, category, last_modified, is_deleted, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), 0, 'synced')
        `, [p.serial_number, p.name, p.price, p.wholesale_price, p.purchase_price, p.quantity, p.min_quantity, p.category]);
        insertedProducts.push({ id: res.lastID, ...p });
    }
    console.log(`✅ تم إدراج ${insertedProducts.length} منتج.`);

    // 3. إدخال العملاء الواقعيين
    const customers = [
        {
            name: 'م. أحمد محمود الشريف',
            phone: '01023456781',
            amount_due: 14500,
            date: '2026-11-02',
            notes: 'عميل دائم، فواتير صيانة وأجهزة بالتقسيط',
            portal_token: crypto.randomUUID()
        },
        {
            name: 'أ. محمد طارق المنشاوي',
            phone: '01145678902',
            amount_due: 6200,
            date: '2026-11-05',
            notes: 'مشتريات مستلزمات مكتبية وشواحن',
            portal_token: crypto.randomUUID()
        },
        {
            name: 'د. سارة عبد الرحمن الألفي',
            phone: '01278901234',
            amount_due: 0,
            date: '2026-11-10',
            notes: 'عميلة كاش، حساب خالص بالكامل',
            portal_token: crypto.randomUUID()
        },
        {
            name: 'شركة النور للتجارة والتوزيع',
            phone: '01099887766',
            amount_due: 28400,
            date: '2026-11-12',
            notes: 'توريدات إكسسوارات وقطع غيار بالجملة',
            portal_token: crypto.randomUUID()
        },
        {
            name: 'م. كريم إبراهيم عبد الله',
            phone: '01551234567',
            amount_due: 4300,
            date: '2026-11-18',
            notes: 'سداد دفعات كارت شاشة وصيانة هاتف',
            portal_token: crypto.randomUUID()
        }
    ];

    const insertedCustomers = [];
    for (const c of customers) {
        const res = await runQuery(`
            INSERT INTO customers (name, phone, amount_due, date, notes, portal_token, last_modified, is_deleted, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, datetime('now'), 0, 'synced')
        `, [c.name, c.phone, c.amount_due, c.date, c.notes, c.portal_token]);
        insertedCustomers.push({ id: res.lastID, ...c });
    }
    console.log(`✅ تم إدراج ${insertedCustomers.length} عميل.`);

    // 4. إدخال كشف معاملات العملاء (Customer Transactions) والمبيعات (Sales)
    const cust1 = insertedCustomers[0];
    const prod1 = insertedProducts[0]; // iPhone 15 Pro Max
    await runQuery(`
        INSERT INTO customer_transactions (customer_id, date, time, item, price, quantity, total, type, product_id, notes, last_modified, is_deleted, sync_status)
        VALUES (?, '2026-11-03', '02:30 م', ?, ?, 1, ?, 'sale', ?, 'فاتورة بيع جهاز iPhone جديد', datetime('now'), 0, 'synced')
    `, [cust1.id, prod1.name, prod1.price, prod1.price, prod1.id]);

    await runQuery(`
        INSERT INTO sales (customer_id, product_id, product_name, price, quantity, total, date, last_modified, is_deleted, sync_status)
        VALUES (?, ?, ?, ?, 1, ?, '2026-11-03', datetime('now'), 0, 'synced')
    `, [cust1.id, prod1.id, prod1.name, prod1.price, prod1.price]);

    // دفعة للعميل 1 بقيمة 44000
    await runQuery(`
        INSERT INTO payments (customer_id, amount, payment_method, date, time, notes, last_modified, is_deleted, sync_status)
        VALUES (?, 44000, 'cash', '2026-11-04', '04:15 م', 'دفعة مقدم نقدية عند الاستلام', datetime('now'), 0, 'synced')
    `, [cust1.id]);

    const cust2 = insertedCustomers[1];
    const prod5 = insertedProducts[4]; // Watch 9
    await runQuery(`
        INSERT INTO customer_transactions (customer_id, date, time, item, price, quantity, total, type, product_id, notes, last_modified, is_deleted, sync_status)
        VALUES (?, '2026-11-06', '04:15 م', ?, ?, 1, ?, 'sale', ?, 'شراء ساعة ذكية', datetime('now'), 0, 'synced')
    `, [cust2.id, prod5.name, prod5.price, prod5.price, prod5.id]);

    await runQuery(`
        INSERT INTO payments (customer_id, amount, payment_method, date, time, notes, last_modified, is_deleted, sync_status)
        VALUES (?, 12300, 'cash', '2026-11-08', '05:30 م', 'دفعة أولى كاش', datetime('now'), 0, 'synced')
    `, [cust2.id]);

    const cust3 = insertedCustomers[2];
    const prod4 = insertedProducts[3]; // AirPods Pro
    await runQuery(`
        INSERT INTO customer_transactions (customer_id, date, time, item, price, quantity, total, type, product_id, notes, last_modified, is_deleted, sync_status)
        VALUES (?, '2026-11-10', '12:00 م', ?, ?, 1, ?, 'sale', ?, 'سماعة AirPods Pro 2', datetime('now'), 0, 'synced')
    `, [cust3.id, prod4.name, prod4.price, prod4.price, prod4.id]);

    await runQuery(`
        INSERT INTO payments (customer_id, amount, payment_method, date, time, notes, last_modified, is_deleted, sync_status)
        VALUES (?, 11200, 'cash', '2026-11-10', '12:05 م', 'سداد المبلغ بالكامل فوراً', datetime('now'), 0, 'synced')
    `, [cust3.id]);

    const cust4 = insertedCustomers[3];
    const prod6 = insertedProducts[5]; // Anker 65W
    const prod8 = insertedProducts[7]; // PowerBank
    await runQuery(`
        INSERT INTO customer_transactions (customer_id, date, time, item, price, quantity, total, type, product_id, notes, last_modified, is_deleted, sync_status)
        VALUES (?, '2026-11-14', '11:20 ص', ?, ?, 10, ?, 'sale', ?, 'طلب توريد شواحن أنكر 65W', datetime('now'), 0, 'synced')
    `, [cust4.id, prod6.name, prod6.price, prod6.price * 10, prod6.id]);

    await runQuery(`
        INSERT INTO customer_transactions (customer_id, date, time, item, price, quantity, total, type, product_id, notes, last_modified, is_deleted, sync_status)
        VALUES (?, '2026-11-15', '01:00 م', ?, ?, 10, ?, 'sale', ?, 'طلب توريد باور بانك 20,000mAh', datetime('now'), 0, 'synced')
    `, [cust4.id, prod8.name, prod8.price, prod8.price * 10, prod8.id]);

    await runQuery(`
        INSERT INTO payments (customer_id, amount, payment_method, date, time, notes, last_modified, is_deleted, sync_status)
        VALUES (?, 7100, 'cash', '2026-11-16', '02:00 م', 'دفعة تحويل تجاري', datetime('now'), 0, 'synced')
    `, [cust4.id]);

    const cust5 = insertedCustomers[4];
    const prod3 = insertedProducts[2]; // Xiaomi Note 13
    await runQuery(`
        INSERT INTO customer_transactions (customer_id, date, time, item, price, quantity, total, type, product_id, notes, last_modified, is_deleted, sync_status)
        VALUES (?, '2026-11-19', '05:45 م', ?, ?, 1, ?, 'sale', ?, 'هاتف شاومي ريدمي نوت 13 برو', datetime('now'), 0, 'synced')
    `, [cust5.id, prod3.name, prod3.price, prod3.price, prod3.id]);

    await runQuery(`
        INSERT INTO payments (customer_id, amount, payment_method, date, time, notes, last_modified, is_deleted, sync_status)
        VALUES (?, 9500, 'cash', '2026-11-20', '06:00 م', 'سداد نقدي من الحساب', datetime('now'), 0, 'synced')
    `, [cust5.id]);

    console.log('✅ تم إدراج فواتير ومعاملات ودفعات العملاء بنجاح.');

    // 5. إدخال حركات الخزينة اليومية (Transactions) لصفحة الرئيسية (index.html)
    const dailyTx = [
        { date: '2026-11-20', time: '11:15 ص', item: 'مبيعات كاش - كابلات وشواحن أنكر', account: 2100, withdraw: 0, notes: 'مبيعات نقدية مباشرة من المحل' },
        { date: '2026-11-21', time: '01:45 م', item: 'فاتورة كهرباء وإنترنت للمحل', account: 0, withdraw: 850, notes: 'سداد فواتير المرافق الشهرية' },
        { date: '2026-11-22', time: '03:20 م', item: 'مبيعات كاش - سماعة ايربودز برو 2', account: 11200, withdraw: 0, notes: 'بيع مباشر كاش' },
        { date: '2026-11-23', time: '12:10 م', item: 'دفعة سداد مورد شواحن وبطاريات', account: 0, withdraw: 12000, notes: 'سداد حساب شركة الأمل للاستيراد' },
        { date: '2026-11-24', time: '04:30 م', item: 'تحصيل قسط عميل - م. أحمد الشريف', account: 15000, withdraw: 0, notes: 'إيداع خزينة نقدي' },
        { date: '2026-11-25', time: '10:00 ص', item: 'مبيعات هاتف Samsung Galaxy S24 Ultra', account: 52000, withdraw: 0, notes: 'فاتورة نقدية رقم #10842' },
        { date: '2026-11-25', time: '12:30 م', item: 'مصاريف ضيافة وبوفيه ونثريات', account: 0, withdraw: 180, notes: 'نثريات تشغيل يومية للمحل' },
        { date: '2026-11-25', time: '02:15 م', item: 'مبيعات إكسسوارات وجرابات MagSafe', account: 1750, withdraw: 0, notes: 'مبيعات نقدية متفرقة' }
    ];

    for (const tx of dailyTx) {
        await runQuery(`
            INSERT INTO transactions (date, time, item, account, withdraw, notes, last_modified, is_deleted, sync_status)
            VALUES (?, ?, ?, ?, ?, ?, datetime('now'), 0, 'synced')
        `, [tx.date, tx.time, tx.item, tx.account, tx.withdraw, tx.notes]);
    }
    console.log(`✅ تم إدراج ${dailyTx.length} حركة بالخزينة لصفحة الرئيسية.`);

    // 6. إضافة مستخدم إضافي (كاشير) في جدول المستخدمين
    const existingCashier = await getAll('SELECT * FROM users WHERE username = ?', ['cashier']);
    if (existingCashier.length === 0) {
        await runQuery(`
            INSERT INTO users (username, password, role, permissions, last_modified, is_deleted)
            VALUES ('cashier', '123456', 'user', '["page_index","page_products","page_customers"]', datetime('now'), 0)
        `);
        console.log('✅ تم إدراج مستخدم تجريبي إضافي (cashier / 123456).');
    }

    // 7. مزامنة البيانات مع Supabase
    if (supabase) {
        console.log('☁️ بدء المزامنة المباشرة مع Supabase...');

        try {
            await supabase.from('customer_transactions').delete().neq('id', 0);
            await supabase.from('payments').delete().neq('id', 0);
            await supabase.from('sales').delete().neq('id', 0);
            await supabase.from('customers').delete().neq('id', 0);
            await supabase.from('products').delete().neq('id', 0);
            console.log('☁️ تم تنظيف جداول Supabase القديمة.');
        } catch (delErr) {
            console.warn('تنبيه أثناء تنظيف السحابة:', delErr.message);
        }

        // أ) المنتجات
        const localProds = await getAll('SELECT id, serial_number, name, price, wholesale_price, purchase_price, quantity, min_quantity, category, is_deleted, last_modified FROM products');
        const { error: prodSyncErr } = await supabase.from('products').upsert(localProds);
        if (prodSyncErr) {
            console.error('❌ خطأ مزامنة المنتجات مع Supabase:', prodSyncErr.message);
        } else {
            console.log(`☁️ تمت مزامنة ${localProds.length} منتج بنجاح في Supabase!`);
        }

        // ب) العملاء
        const localCusts = await getAll('SELECT id, name, phone, amount_due, date, notes, portal_token, is_deleted, last_modified FROM customers');
        const { error: custSyncErr } = await supabase.from('customers').upsert(localCusts);
        if (custSyncErr) {
            console.error('❌ خطأ مزامنة العملاء مع Supabase:', custSyncErr.message);
        } else {
            console.log(`☁️ تمت مزامنة ${localCusts.length} عميل بنجاح في Supabase!`);
        }

        // ج) حركات العملاء
        const localCT = await getAll('SELECT id, customer_id, date, time, item, price, quantity, total, type, product_id, notes, is_deleted, last_modified FROM customer_transactions');
        const { error: ctSyncErr } = await supabase.from('customer_transactions').upsert(localCT);
        if (ctSyncErr) {
            console.error('❌ خطأ مزامنة حركات العملاء مع Supabase:', ctSyncErr.message);
        } else {
            console.log(`☁️ تمت مزامنة ${localCT.length} حركة عميل بنجاح في Supabase!`);
        }

        // د) المدفوعات
        const localPayments = await getAll('SELECT id, customer_id, amount, payment_method, date, time, notes, is_deleted, last_modified FROM payments');
        const { error: paySyncErr } = await supabase.from('payments').upsert(localPayments);
        if (paySyncErr) {
            console.error('❌ خطأ مزامنة المدفوعات مع Supabase:', paySyncErr.message);
        } else {
            console.log(`☁️ تمت مزامنة ${localPayments.length} دفعة بنجاح في Supabase!`);
        }

        // هـ) المبيعات
        const localSales = await getAll('SELECT id, customer_id, product_id, product_name, price, quantity, total, date, is_deleted, last_modified FROM sales');
        if (localSales.length > 0) {
            const { error: saleSyncErr } = await supabase.from('sales').upsert(localSales);
            if (saleSyncErr) {
                console.error('❌ خطأ مزامنة المبيعات مع Supabase:', saleSyncErr.message);
            } else {
                console.log(`☁️ تمت مزامنة ${localSales.length} مبيعات بنجاح في Supabase!`);
            }
        }
    } else {
        console.warn('⚠️ لم يتم العثور على مفاتيح Supabase للمزامنة.');
    }

    db.close();
    console.log('🎉 اكتملت عملية تجهيز ومزامنة البيانات بنجاح!');
}

seedData().catch(err => {
    console.error('❌ حدث خطأ أثناء الحقن:', err);
    db.close();
});
