// src/AdminApp.jsx
import React, { useEffect, useRef, useState } from 'react';
import { supabase, checkSupabaseConnection, supabaseConfigMissing } from './supabaseClient';
import { useDarkMode } from './useDarkMode';
import {
  Package,
  Users,
  AlertTriangle,
  Moon,
  Sun,
  LogOut,
  Search,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  Phone,
  LayoutGrid,
  Wifi,
  WifiOff,
  ExternalLink,
  ShieldCheck,
  TrendingDown,
  Layers,
} from 'lucide-react';

import './AdminApp.css';

const PAGE_SIZE = 1000;

// Supabase caps a single response at 1000 rows. Fetch every page so totals
// never silently miss older transactions.
async function fetchAllRows(table, select, configure) {
  let from = 0;
  const rows = [];

  while (true) {
    let query = supabase.from(table).select(select);
    if (configure) query = configure(query);
    query = query.range(from, from + PAGE_SIZE - 1);

    const { data, error } = await query;
    if (error) throw error;

    const batch = data || [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return rows;
}

const formatMoney = (value) =>
  Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatCount = (value) => Number(value || 0).toLocaleString('en-US');

const formatDate = (value) => {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  if (!year || !month || !day) return String(value);
  return `${day}/${month}/${year}`;
};

const isLowStock = (product) =>
  Number(product.quantity) <= Number(product.min_quantity);

function AdminApp() {
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [dataError, setDataError] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'products', 'customers', 'low-stock'
  const [searchTerm, setSearchTerm] = useState('');
  const [searchType, setSearchType] = useState('all');
  const [loading, setLoading] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const [connectionChecked, setConnectionChecked] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('online');
  const [lowStockProducts, setLowStockProducts] = useState([]);
  const [copiedCustomerId, setCopiedCustomerId] = useState(null);
  const [showLowStockBanner, setShowLowStockBanner] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [darkMode, toggleDarkMode] = useDarkMode();

  const userRef = useRef(null);
  const lowStockReadyRef = useRef(false);
  const notifiedLowStockRef = useRef(new Set());

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    let mounted = true;

    const initializeApp = async () => {
      const connectionResult = await checkSupabaseConnection();
      if (!mounted) return;

      if (!connectionResult.success) {
        setConnectionError(connectionResult.message);
        setConnectionChecked(true);
        return;
      }

      setConnectionChecked(true);
      await checkCurrentSession();
    };

    initializeApp();

    const handleOnline = () => setConnectionStatus('online');
    const handleOffline = () => setConnectionStatus('offline');
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Refresh low-stock data quietly in the background, but only while an
    // admin is signed in and the tab is visible.
    const checkLowStockInterval = setInterval(() => {
      if (!document.hidden) checkLowStockProducts();
    }, 60000);

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setProducts([]);
        setCustomers([]);
        setLowStockProducts([]);
        setLastUpdated(null);
        lowStockReadyRef.current = false;
        notifiedLowStockRef.current = new Set();
      }
    });

    return () => {
      mounted = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(checkLowStockInterval);
      authListener?.subscription?.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkCurrentSession = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        setUser(session.user);
        requestNotificationPermission();
        await loadData();
      }
    } catch (error) {
      console.error('Session check error:', error);
    }
  };

  const requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch (error) {
        console.error('Notification error:', error);
      }
    }
  };

  const checkLowStockProducts = async () => {
    // Never query cloud data before the admin signs in.
    if (!userRef.current) return;

    try {
      const productsData = await fetchAllRows('products', '*', (query) =>
        query.eq('is_deleted', false).order('id', { ascending: true })
      );

      const lowStock = productsData.filter(isLowStock);
      setLowStockProducts(lowStock);

      const currentIds = new Set(lowStock.map((product) => String(product.id)));

      // The first snapshot only establishes a baseline. Notify afterwards,
      // and only for products that have newly become low on stock.
      if (!lowStockReadyRef.current) {
        lowStockReadyRef.current = true;
        notifiedLowStockRef.current = currentIds;
        return;
      }

      const newlyLow = lowStock.filter(
        (product) => !notifiedLowStockRef.current.has(String(product.id))
      );
      notifiedLowStockRef.current = currentIds;

      if (newlyLow.length > 0 && !document.hidden && Notification.permission === 'granted') {
        const names = newlyLow.slice(0, 3).map((product) => product.name).join('، ');
        new Notification('تنبيه: منتجات منخفضة المخزون', {
          body: `${newlyLow.length} منتج بحاجة لإعادة الشراء: ${names}`,
          icon: '/favicon.ico',
          tag: 'low-stock',
        });
      }
    } catch (error) {
      console.error('Low stock check error:', error);
    }
  };

  const loadData = async () => {
    setLoading(true);
    setDataError('');

    try {
      const [productsData, customersData] = await Promise.all([
        fetchAllRows('products', '*', (query) =>
          query.eq('is_deleted', false).order('id', { ascending: true })
        ),
        fetchAllRows('customers', '*', (query) =>
          query.eq('is_deleted', false).order('id', { ascending: true })
        ),
      ]);

      setProducts(productsData);

      const lowStock = productsData.filter(isLowStock);
      setLowStockProducts(lowStock);
      lowStockReadyRef.current = true;
      notifiedLowStockRef.current = new Set(lowStock.map((product) => String(product.id)));

      // Two aggregate queries instead of two requests per customer.
      let balances = null;
      try {
        const [transactions, payments] = await Promise.all([
          fetchAllRows('customer_transactions', 'id,customer_id,type,total', (query) =>
            query.eq('is_deleted', false).order('id', { ascending: true })
          ),
          fetchAllRows('payments', 'id,customer_id,amount', (query) =>
            query.eq('is_deleted', false).order('id', { ascending: true })
          ),
        ]);

        balances = new Map();

        transactions.forEach((transaction) => {
          const key = String(transaction.customer_id);
          const amount = Math.abs(Number(transaction.total) || 0);
          const delta = transaction.type === 'return' ? -amount : amount;
          balances.set(key, (balances.get(key) || 0) + delta);
        });

        payments.forEach((payment) => {
          const key = String(payment.customer_id);
          balances.set(key, (balances.get(key) || 0) - (Number(payment.amount) || 0));
        });
      } catch (balanceError) {
        // Keep the dashboard usable: fall back to the synced amount_due field.
        console.error('Balance aggregation error:', balanceError);
        balances = null;
      }

      const customersWithBalance = customersData.map((customer) => ({
        ...customer,
        totalBalance: balances
          ? balances.get(String(customer.id)) || 0
          : Number(customer.amount_due) || 0,
      }));

      setCustomers(customersWithBalance);
      setLastUpdated(new Date());
    } catch (error) {
      console.error('Load data error:', error);
      setDataError('فشل تحميل البيانات من السحابة. تحقق من الاتصال ثم أعد المحاولة.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (event) => {
    if (event) event.preventDefault();
    try {
      setAuthError('');
      setLoading(true);

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          setAuthError('البريد الإلكتروني أو كلمة المرور غير صحيحة');
        } else {
          setAuthError(`خطأ في تسجيل الدخول: ${error.message}`);
        }
        return false;
      }

      if (data?.user) {
        setUser(data.user);
        requestNotificationPermission();
        await loadData();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Sign in error:', error);
      setAuthError('حدث خطأ غير متوقع أثناء تسجيل الدخول');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    try {
      setLoading(true);
      await supabase.auth.signOut();
      setUser(null);
      setProducts([]);
      setCustomers([]);
      setLowStockProducts([]);
      setDataError('');
      setLastUpdated(null);
      setSearchTerm('');
      setActiveTab('all');
      setShowLowStockBanner(true);
      lowStockReadyRef.current = false;
      notifiedLowStockRef.current = new Set();
    } catch (error) {
      console.error('Sign out error:', error);
    } finally {
      setLoading(false);
    }
  };

  const copyCustomerLink = (customer) => {
    const tokenOrSlug =
      customer.portal_token || `${String(customer.name || '').replace(/\s+/g, '-')}-${customer.id}`;
    const link = `${window.location.origin}/customer/${tokenOrSlug}`;

    const markCopied = () => {
      setCopiedCustomerId(customer.id);
      setTimeout(() => setCopiedCustomerId(null), 2500);
    };

    navigator.clipboard.writeText(link).then(markCopied).catch(() => {
      const textArea = document.createElement('textarea');
      textArea.value = link;
      textArea.setAttribute('readonly', '');
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        markCopied();
      } finally {
        document.body.removeChild(textArea);
      }
    });
  };

  const selectTab = (tab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Filtering
  const filterProducts = (list) => {
    let result = list;
    if (activeTab === 'low-stock') result = result.filter(isLowStock);
    if (!searchTerm) return result;

    const term = searchTerm.toLowerCase();
    return result.filter(
      (product) =>
        String(product.name || '').toLowerCase().includes(term) ||
        String(product.serial_number || '').toLowerCase().includes(term) ||
        String(product.category || '').toLowerCase().includes(term)
    );
  };

  const filterCustomers = (list) => {
    if (activeTab === 'low-stock') return [];
    if (!searchTerm) return list;

    const term = searchTerm.toLowerCase();
    return list.filter((customer) => {
      const nameMatch = String(customer.name || '').toLowerCase().includes(term);
      const phoneMatch = String(customer.phone || '').includes(searchTerm);
      if (searchType === 'name') return nameMatch;
      if (searchType === 'phone') return phoneMatch;
      return nameMatch || phoneMatch;
    });
  };

  const filteredProducts = filterProducts(products);
  const filteredCustomers = filterCustomers(customers);

  const inventoryValue = products.reduce(
    (sum, product) => sum + (Number(product.price) || 0) * (Number(product.quantity) || 0),
    0
  );
  const totalUnits = products.reduce(
    (sum, product) => sum + (Number(product.quantity) || 0),
    0
  );

  // Connection check screen
  if (!connectionChecked) {
    return (
      <div className={`login-container ${darkMode ? 'dark-mode' : ''}`} dir="rtl">
        <div className="loading">
          <div className="spinner"></div>
          <p>جاري التحقق من الاتصال السحابي...</p>
        </div>
      </div>
    );
  }

  // Connection error screen
  if (connectionError) {
    return (
      <div className={`login-container ${darkMode ? 'dark-mode' : ''}`} dir="rtl">
        <button
          type="button"
          className="dark-mode-toggle-login"
          onClick={toggleDarkMode}
          aria-label={darkMode ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
        >
          {darkMode ? <Sun size={20} /> : <Moon size={20} />}
        </button>

        <div className="login-box connection-error-box">
          <div className="error-icon-box">
            <AlertTriangle size={42} />
          </div>
          <h1>تعذر الاتصال بـ Supabase</h1>
          <div className="error-message" role="alert">
            <p>{connectionError}</p>
            {supabaseConfigMissing ? (
              <p className="error-hint">
                أضف <code>VITE_SUPABASE_URL</code> و <code>VITE_SUPABASE_ANON_KEY</code> في
                إعدادات الاستضافة ثم أعد النشر.
              </p>
            ) : (
              <p className="error-hint">تأكد من صحة المفاتيح في ملف .env وتوفر اتصال بالإنترنت.</p>
            )}
          </div>
          <button
            type="button"
            className="login-btn"
            onClick={() => window.location.reload()}
          >
            <RefreshCw size={18} className="inline ml-2" /> إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  // Login screen
  if (!user) {
    return (
      <div className={`login-container ${darkMode ? 'dark-mode' : ''}`} dir="rtl">
        <button
          type="button"
          className="dark-mode-toggle-login"
          onClick={toggleDarkMode}
          aria-label={darkMode ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
        >
          {darkMode ? <Sun size={20} /> : <Moon size={20} />}
        </button>

        <div className="login-box">
          <div className="brand-logo">
            <ShieldCheck size={36} aria-hidden="true" />
          </div>
          <h1>لوحة إدارة نُمو</h1>
          <p className="login-subtitle">سجل الدخول بحساب الأدمن لإدارة المبيعات والعملاء</p>

          {authError && (
            <div className="error-message" role="alert">
              {authError}
            </div>
          )}

          <form onSubmit={handleSignIn}>
            <div className="input-group">
              <label className="sr-only" htmlFor="admin-email">
                البريد الإلكتروني للأدمن
              </label>
              <input
                id="admin-email"
                type="email"
                inputMode="email"
                autoComplete="username"
                placeholder="البريد الإلكتروني للأدمن"
                className="ltr-input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>

            <div className="input-group password-group">
              <label className="sr-only" htmlFor="admin-password">
                كلمة المرور
              </label>
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="كلمة المرور"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                className="toggle-password"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            <button
              type="submit"
              className="login-btn"
              disabled={loading}
              aria-busy={loading}
            >
              {loading ? (
                <>
                  <RefreshCw className="animate-spin inline ml-2" size={18} /> جاري الدخول...
                </>
              ) : (
                'تسجيل الدخول'
              )}
            </button>
          </form>

          <p className="login-footnote">بياناتك محفوظة في قاعدة بيانات مستقلة وآمنة</p>
        </div>
      </div>
    );
  }

  // Main dashboard
  return (
    <div className={`admin-app ${darkMode ? 'dark-mode' : ''}`} dir="rtl">
      <div className={`connection-status-pill ${connectionStatus}`} role="status">
        {connectionStatus === 'online' ? (
          <>
            <Wifi size={14} /> <span>متصل بالسحابة</span>
          </>
        ) : (
          <>
            <WifiOff size={14} /> <span>غير متصل</span>
          </>
        )}
      </div>

      <header className="modern-header">
        <div className="header-brand">
          <div className="brand-mark" aria-hidden="true">
            <ShieldCheck size={26} />
          </div>
          <div className="header-info">
            <h1>لوحة تحكم المتجر</h1>
            <p className="welcome-admin">
              مرحباً بك، <span className="admin-email">{user.email}</span>
              {lastUpdated && (
                <span className="last-updated">
                  {' '}• آخر تحديث {lastUpdated.toLocaleTimeString('en-GB', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="action-icon-btn"
            onClick={loadData}
            title="تحديث البيانات"
            aria-label="تحديث البيانات"
            disabled={loading}
          >
            <RefreshCw size={19} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            className="action-icon-btn"
            onClick={toggleDarkMode}
            title={darkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
            aria-label={darkMode ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
            aria-pressed={darkMode}
          >
            {darkMode ? <Sun size={19} /> : <Moon size={19} />}
          </button>

          <button
            type="button"
            className="action-icon-btn logout-btn"
            onClick={signOut}
            title="تسجيل الخروج"
            aria-label="تسجيل الخروج"
          >
            <LogOut size={19} />
          </button>
        </div>
      </header>

      {dataError && (
        <div className="inline-alert" role="alert">
          <AlertTriangle size={18} />
          <span>{dataError}</span>
          <button type="button" onClick={loadData} disabled={loading}>
            {loading ? 'جاري المحاولة...' : 'إعادة المحاولة'}
          </button>
        </div>
      )}

      {lowStockProducts.length > 0 && showLowStockBanner && (
        <div className="stock-alert-banner">
          <div className="stock-alert-content">
            <div className="alert-icon-wrapper">
              <AlertTriangle size={24} className="alert-icon" />
            </div>
            <div>
              <strong>تنبيه نقص المخزون:</strong> يوجد{' '}
              <span className="badge-count">{lowStockProducts.length}</span> منتج قارب على النفاد
              <p className="stock-names">
                {lowStockProducts.slice(0, 4).map((product) => product.name).join(' • ')}
              </p>
            </div>
          </div>
          <div className="stock-alert-actions">
            <button
              type="button"
              className="view-stock-btn"
              onClick={() => selectTab('low-stock')}
            >
              عرض المنتجات
            </button>
            <button
              type="button"
              className="dismiss-alert-btn"
              onClick={() => setShowLowStockBanner(false)}
            >
              إخفاء
            </button>
          </div>
        </div>
      )}

      <div className="stats-row">
        <button
          type="button"
          className={`stat-card ${activeTab === 'products' ? 'active' : ''}`}
          onClick={() => selectTab('products')}
        >
          <div className="stat-icon prod-icon">
            <Package size={24} />
          </div>
          <div className="stat-text">
            <span>إجمالي المنتجات</span>
            <strong>{formatCount(products.length)}</strong>
          </div>
        </button>

        <button
          type="button"
          className={`stat-card ${activeTab === 'customers' ? 'active' : ''}`}
          onClick={() => selectTab('customers')}
        >
          <div className="stat-icon cust-icon">
            <Users size={24} />
          </div>
          <div className="stat-text">
            <span>إجمالي العملاء</span>
            <strong>{formatCount(customers.length)}</strong>
          </div>
        </button>

        <button
          type="button"
          className={`stat-card ${activeTab === 'low-stock' ? 'active' : ''} ${lowStockProducts.length > 0 ? 'warning' : ''}`}
          onClick={() => selectTab('low-stock')}
        >
          <div className="stat-icon alert-icon-box">
            <TrendingDown size={24} />
          </div>
          <div className="stat-text">
            <span>نقص المخزون</span>
            <strong>{formatCount(lowStockProducts.length)}</strong>
          </div>
        </button>

        <button
          type="button"
          className="stat-card"
          onClick={() => selectTab('products')}
        >
          <div className="stat-icon stock-icon">
            <Layers size={24} />
          </div>
          <div className="stat-text">
            <span>قيمة المخزون</span>
            <strong className="stat-money">{formatMoney(inventoryValue)}</strong>
            <small className="stat-sub">{formatCount(totalUnits)} قطعة متاحة</small>
          </div>
        </button>
      </div>

      <div className="search-toolbar">
        <div className="search-input-box">
          <Search size={20} className="search-icon" aria-hidden="true" />
          <label className="sr-only" htmlFor="dashboard-search">
            بحث
          </label>
          <input
            id="dashboard-search"
            type="text"
            placeholder={
              activeTab === 'customers'
                ? 'ابحث باسم العميل أو رقم هاتفه...'
                : activeTab === 'low-stock'
                  ? 'ابحث في المنتجات منخفضة المخزون...'
                  : 'ابحث باسم المنتج أو الرقم التسلسلي...'
            }
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              className="clear-search"
              onClick={() => setSearchTerm('')}
              aria-label="مسح البحث"
            >
              ×
            </button>
          )}
        </div>

        {activeTab === 'customers' && (
          <div className="search-type-filters" role="group" aria-label="نوع البحث">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'name', label: 'بالاسم' },
              { id: 'phone', label: 'بالهاتف' },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                className={`pill ${searchType === option.id ? 'active' : ''}`}
                onClick={() => setSearchType(option.id)}
                aria-pressed={searchType === option.id}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="desktop-tabs" role="tablist" aria-label="أقسام لوحة التحكم">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => setActiveTab('all')}
          role="tab"
          aria-selected={activeTab === 'all'}
        >
          <LayoutGrid size={18} /> الكل
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'products' ? 'active' : ''}`}
          onClick={() => setActiveTab('products')}
          role="tab"
          aria-selected={activeTab === 'products'}
        >
          <Package size={18} /> المنتجات ({formatCount(products.length)})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'customers' ? 'active' : ''}`}
          onClick={() => setActiveTab('customers')}
          role="tab"
          aria-selected={activeTab === 'customers'}
        >
          <Users size={18} /> العملاء ({formatCount(customers.length)})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'low-stock' ? 'active' : ''}`}
          onClick={() => setActiveTab('low-stock')}
          role="tab"
          aria-selected={activeTab === 'low-stock'}
        >
          <AlertTriangle size={18} /> نواقص المخزون ({formatCount(lowStockProducts.length)})
        </button>
      </div>

      <main className="content-container">
        {(activeTab === 'all' || activeTab === 'products' || activeTab === 'low-stock') && (
          <section className="section-block">
            <div className="section-header">
              <h2>
                <Package size={22} className="section-icon product-icon" aria-hidden="true" />
                {activeTab === 'low-stock' ? 'المنتجات منخفضة المخزون' : 'قائمة المنتجات'}
                <span className="count-pill">{formatCount(filteredProducts.length)}</span>
              </h2>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="empty-state">
                <Package size={48} className="empty-icon" />
                <p>لا توجد منتجات مطابقة للبحث</p>
              </div>
            ) : (
              <div className="grid-cards">
                {filteredProducts.map((product) => {
                  const low = isLowStock(product);
                  return (
                    <article
                      key={product.id}
                      className={`item-card product-card ${low ? 'low-stock-border' : ''}`}
                    >
                      <div className="card-top">
                        <span className="category-badge">{product.category || 'عام'}</span>
                        {low && (
                          <span className="stock-alert-tag">
                            <AlertTriangle size={14} className="inline ml-1" /> قارب على النفاد
                          </span>
                        )}
                      </div>

                      <h3 className="card-title">{product.name}</h3>
                      <p className="serial-num">
                        سيريال: <span dir="ltr">{product.serial_number}</span>
                      </p>

                      <div className="card-metrics">
                        <div className="metric">
                          <span className="label">سعر البيع</span>
                          <span className="value price-value">
                            {formatMoney(product.price)} ج.م
                          </span>
                        </div>
                        <div className="metric">
                          <span className="label">الكمية المتاحة</span>
                          <span className={`value ${low ? 'qty-low' : 'qty-ok'}`}>
                            {formatCount(product.quantity)}
                          </span>
                        </div>
                        <div className="metric">
                          <span className="label">سعر الجملة</span>
                          <span className="value">{formatMoney(product.wholesale_price)} ج.م</span>
                        </div>
                        <div className="metric">
                          <span className="label">الحد الأدنى</span>
                          <span className="value">{formatCount(product.min_quantity)}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {(activeTab === 'all' || activeTab === 'customers') && (
          <section className="section-block">
            <div className="section-header">
              <h2>
                <Users size={22} className="section-icon customer-icon" aria-hidden="true" />
                قائمة العملاء
                <span className="count-pill">{formatCount(filteredCustomers.length)}</span>
              </h2>
            </div>

            {filteredCustomers.length === 0 ? (
              <div className="empty-state">
                <Users size={48} className="empty-icon" />
                <p>لا يوجد عملاء مطابقين للبحث</p>
              </div>
            ) : (
              <div className="grid-cards">
                {filteredCustomers.map((customer) => {
                  const copied = copiedCustomerId === customer.id;
                  const balance = Number(customer.totalBalance) || 0;
                  const balanceState = balance > 0 ? 'debt' : balance < 0 ? 'credit' : 'clear';
                  const tokenOrSlug =
                    customer.portal_token ||
                    `${String(customer.name || '').replace(/\s+/g, '-')}-${customer.id}`;

                  return (
                    <article key={customer.id} className="item-card customer-card">
                      <div className="card-top">
                        <span className="cust-date">{formatDate(customer.date)}</span>
                        <span className={`balance-badge ${balanceState}`}>
                          {balance > 0 ? 'مديونية' : balance < 0 ? 'رصيد دائن' : 'خالص'}
                        </span>
                      </div>

                      <h3 className="card-title">{customer.name}</h3>

                      {customer.phone && (
                        <p className="phone-line">
                          <Phone size={14} className="inline ml-1" aria-hidden="true" />
                          <a href={`tel:${customer.phone}`} dir="ltr">
                            {customer.phone}
                          </a>
                        </p>
                      )}

                      <div className="balance-box">
                        <span className="balance-label">الرصيد الإجمالي</span>
                        <strong className={`balance-number ${balanceState}`}>
                          {formatMoney(Math.abs(balance))} ج.م
                        </strong>
                        <span className="balance-hint">
                          {balance > 0
                            ? 'مستحق على العميل'
                            : balance < 0
                              ? 'رصيد دائن للعميل'
                              : 'الحساب خالص'}
                        </span>
                      </div>

                      {customer.notes && (
                        <p className="notes-line">
                          <strong>ملاحظة:</strong> {customer.notes}
                        </p>
                      )}

                      <div className="card-actions-footer">
                        <button
                          type="button"
                          className={`copy-link-btn ${copied ? 'copied' : ''}`}
                          onClick={() => copyCustomerLink(customer)}
                        >
                          {copied ? (
                            <>
                              <Check size={16} /> تم النسخ بنجاح!
                            </>
                          ) : (
                            <>
                              <Copy size={16} /> نسخ رابط البوابة
                            </>
                          )}
                        </button>

                        <a
                          href={`/customer/${tokenOrSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="open-portal-btn"
                          title="فتح بوابة العميل"
                          aria-label={`فتح بوابة العميل ${customer.name}`}
                        >
                          <ExternalLink size={16} />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      <nav className="mobile-bottom-nav" aria-label="التنقل الرئيسي">
        <button
          type="button"
          className={`nav-item ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => selectTab('all')}
          aria-current={activeTab === 'all' ? 'page' : undefined}
        >
          <LayoutGrid size={20} />
          <span>الكل</span>
        </button>

        <button
          type="button"
          className={`nav-item ${activeTab === 'products' ? 'active' : ''}`}
          onClick={() => selectTab('products')}
          aria-current={activeTab === 'products' ? 'page' : undefined}
        >
          <Package size={20} />
          <span>المنتجات</span>
        </button>

        <button
          type="button"
          className={`nav-item ${activeTab === 'customers' ? 'active' : ''}`}
          onClick={() => selectTab('customers')}
          aria-current={activeTab === 'customers' ? 'page' : undefined}
        >
          <Users size={20} />
          <span>العملاء</span>
        </button>

        <button
          type="button"
          className={`nav-item alert-nav ${activeTab === 'low-stock' ? 'active' : ''}`}
          onClick={() => selectTab('low-stock')}
          aria-current={activeTab === 'low-stock' ? 'page' : undefined}
        >
          <div className="icon-with-badge">
            <AlertTriangle size={20} />
            {lowStockProducts.length > 0 && (
              <span className="mini-badge">{formatCount(lowStockProducts.length)}</span>
            )}
          </div>
          <span>النواقص</span>
        </button>

        <button
          type="button"
          className="nav-item"
          onClick={toggleDarkMode}
          aria-label={darkMode ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
          aria-pressed={darkMode}
        >
          {darkMode ? <Sun size={20} /> : <Moon size={20} />}
          <span>المظهر</span>
        </button>
      </nav>
    </div>
  );
}

export default AdminApp;
