// src/CustomerPortal.jsx
import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from './supabaseClient';
import { useDarkMode } from './useDarkMode';
import {
  Calendar,
  Clock,
  CreditCard,
  ShoppingBag,
  Receipt,
  Sun,
  Moon,
  RefreshCw,
  ArrowDown,
  ArrowUp,
  Phone,
  Wallet,
  X,
  Layers,
  ChevronDown,
  UserCheck,
  Printer,
} from 'lucide-react';

import './CustomerPortal.css';

const MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const dateOnly = (value) => String(value || '').slice(0, 10);

const formatDate = (value) => {
  const [year, month, day] = dateOnly(value).split('-');
  if (!year || !month || !day) return String(value || '—');
  return `${day}/${month}/${year}`;
};

const formatMoney = (value) =>
  Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getMonthRange = (year, month) => {
  const monthPart = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: `${year}-${monthPart}-01`,
    end: `${year}-${monthPart}-${String(lastDay).padStart(2, '0')}`,
  };
};

const sortByDate = (a, b) =>
  `${dateOnly(a.date)} ${a.time || ''}`.localeCompare(`${dateOnly(b.date)} ${b.time || ''}`);

const paymentMethodLabel = (method) => {
  if (method === 'cash') return 'نقدي';
  if (method === 'wallet') return 'محفظة إلكترونية';
  return method || 'نقدي';
};

const CustomerPortal = () => {
  const { customerSlug } = useParams();

  const isUUID = Boolean(customerSlug && UUID_RE.test(customerSlug));
  const legacyIdMatch = !isUUID && customerSlug ? customerSlug.match(/-(\d+)$/) : null;
  const legacyCustomerId = legacyIdMatch ? legacyIdMatch[1] : null;

  const [customer, setCustomer] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [payments, setPayments] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [previousBalance, setPreviousBalance] = useState(0);
  const [scrollDirection, setScrollDirection] = useState('down');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [darkMode, toggleDarkMode] = useDarkMode();

  const transactionsRef = useRef(null);
  const topRef = useRef(null);
  const modalRef = useRef(null);
  const requestIdRef = useRef(0);
  const slugRef = useRef(customerSlug);

  const fetchPortalData = async () => {
    if (!customerSlug) throw new Error('invalid-link');

    if (isUUID) {
      const { data, error: portalError } = await supabase.rpc('get_customer_portal', {
        p_token: customerSlug,
      });

      if (portalError || !data) throw new Error('not-found');

      return {
        customer: {
          id: data.id,
          name: data.name,
          phone: data.phone,
          amount_due: data.amount_due,
        },
        allTransactions: (data.transactions || []).filter((row) => !row.is_deleted),
        allPayments: (data.payments || []).filter((row) => !row.is_deleted),
      };
    }

    // Backwards compatibility for old links: /customer/<name>-<id>
    let customerData = null;

    if (legacyCustomerId) {
      const { data, error: customerError } = await supabase
        .from('customers')
        .select('*')
        .eq('id', legacyCustomerId)
        .eq('is_deleted', false)
        .maybeSingle();

      if (customerError) throw customerError;
      customerData = data;
    } else {
      // Accept a portal token that is not in UUID format (older tokens).
      const { data, error: customerError } = await supabase
        .from('customers')
        .select('*')
        .eq('portal_token', customerSlug)
        .eq('is_deleted', false)
        .maybeSingle();

      if (customerError) throw customerError;
      customerData = data;
    }

    if (!customerData) throw new Error('not-found');

    const [transactionsResult, paymentsResult] = await Promise.all([
      supabase
        .from('customer_transactions')
        .select('*, products(name, serial_number)')
        .eq('customer_id', customerData.id)
        .eq('is_deleted', false)
        .order('date', { ascending: true }),
      supabase
        .from('payments')
        .select('*')
        .eq('customer_id', customerData.id)
        .eq('is_deleted', false)
        .order('date', { ascending: true }),
    ]);

    if (transactionsResult.error) throw transactionsResult.error;
    if (paymentsResult.error) throw paymentsResult.error;

    return {
      customer: customerData,
      allTransactions: transactionsResult.data || [],
      allPayments: paymentsResult.data || [],
    };
  };

  const loadCustomerData = async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    if (!customerSlug) {
      setError('رابط العميل غير صالح');
      setLoading(false);
      return;
    }

    if (customer) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const { customer: customerData, allTransactions, allPayments } = await fetchPortalData();
      if (requestId !== requestIdRef.current) return;

      const { start, end } = getMonthRange(selectedYear, selectedMonth);

      const previousSales = allTransactions
        .filter((row) => dateOnly(row.date) < start && row.type === 'sale')
        .reduce((sum, row) => sum + (Number(row.total) || 0), 0);
      const previousReturns = allTransactions
        .filter((row) => dateOnly(row.date) < start && row.type === 'return')
        .reduce((sum, row) => sum + Math.abs(Number(row.total) || 0), 0);
      const previousPayments = allPayments
        .filter((row) => dateOnly(row.date) < start)
        .reduce((sum, row) => sum + (Number(row.amount) || 0), 0);

      const monthTransactions = allTransactions
        .filter((row) => dateOnly(row.date) >= start && dateOnly(row.date) <= end)
        .sort(sortByDate);
      const monthPayments = allPayments
        .filter((row) => dateOnly(row.date) >= start && dateOnly(row.date) <= end)
        .sort(sortByDate);

      setCustomer(customerData);
      setPreviousBalance(previousSales - previousReturns - previousPayments);
      setTransactions(monthTransactions);
      setPayments(monthPayments);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;

      if (err?.message === 'invalid-link') {
        setError('رابط العميل غير صالح');
      } else if (err?.message === 'not-found') {
        setError('العميل غير موجود أو الرابط غير صالح');
      } else {
        console.error('Error loading customer data:', err);
        setError('فشل في تحميل البيانات. تحقق من الاتصال ثم حاول مرة أخرى.');
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    // A different customer link must never show the previous customer's data.
    if (slugRef.current !== customerSlug) {
      slugRef.current = customerSlug;
      setCustomer(null);
      setTransactions([]);
      setPayments([]);
      setPreviousBalance(0);
      setLoading(true);
      setRefreshing(false);
    }

    setSelectedRecord(null);
    setShowModal(false);
    loadCustomerData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerSlug, selectedMonth, selectedYear]);

  // Close the modal with Escape and prevent the page behind it from scrolling.
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowModal(false);
    };

    if (showModal) {
      document.addEventListener('keydown', handleKeyDown);
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.removeEventListener('keydown', handleKeyDown);
        document.body.style.overflow = previousOverflow;
      };
    }

    return undefined;
  }, [showModal]);

  const calculateTotals = () => {
    const totalSales = transactions
      .filter((row) => row.type === 'sale')
      .reduce((sum, row) => sum + (Number(row.total) || 0), 0);

    const totalReturns = transactions
      .filter((row) => row.type === 'return')
      .reduce((sum, row) => sum + Math.abs(Number(row.total) || 0), 0);

    const totalPayments = payments.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
    const monthNet = totalSales - totalReturns - totalPayments;

    return {
      totalSales,
      totalReturns,
      totalPayments,
      monthNet,
      totalBalance: previousBalance + monthNet,
    };
  };

  const { totalSales, totalReturns, totalPayments, monthNet, totalBalance } = calculateTotals();

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 10 }, (_, index) => currentYear - 5 + index);

  const getCombinedRecords = () => {
    const combined = [];

    transactions.forEach((transaction) => {
      combined.push({
        id: `t-${transaction.id}`,
        type: 'transaction',
        date: transaction.date,
        data: transaction,
        amount:
          transaction.type === 'sale'
            ? Math.abs(Number(transaction.total) || 0)
            : -Math.abs(Number(transaction.total) || 0),
      });
    });

    payments.forEach((payment) => {
      combined.push({
        id: `p-${payment.id}`,
        type: 'payment',
        date: payment.date,
        data: payment,
        amount: -Math.abs(Number(payment.amount) || 0),
      });
    });

    return combined.sort(sortByDate);
  };

  const openRecordDetails = (record) => {
    setSelectedRecord(record);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedRecord(null);
  };

  const handleScrollButtonClick = () => {
    const scrollY = window.scrollY;
    const windowHeight = window.innerHeight;
    const documentHeight = document.documentElement.scrollHeight;

    if (scrollY + windowHeight >= documentHeight - 80) {
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setScrollDirection('down');
    } else {
      window.scrollTo({ top: documentHeight, behavior: 'smooth' });
      setScrollDirection('up');
    }
  };

  if (loading && !customer) {
    return (
      <div className={`customer-portal loading-state ${darkMode ? 'dark-mode' : ''}`} dir="rtl">
        <div className="spinner"></div>
        <p>جاري تحميل كشف الحساب...</p>
      </div>
    );
  }

  if (error && !customer) {
    return (
      <div className={`customer-portal error-state ${darkMode ? 'dark-mode' : ''}`} dir="rtl">
        <div className="error-card">
          <div className="error-icon">
            <X size={30} />
          </div>
          <h2>عذراً، تعذر فتح الكشف</h2>
          <p>{error}</p>
          <button type="button" onClick={() => window.location.reload()} className="refresh-btn">
            <RefreshCw size={16} /> إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  const combinedRecords = getCombinedRecords();

  // Running balance is keyed by record id, so filtering the visible list never
  // corrupts the balance that follows each row.
  const balanceByRecordId = new Map();
  let running = previousBalance;
  combinedRecords.forEach((record) => {
    running += record.amount;
    balanceByRecordId.set(record.id, running);
  });

  const filteredRecords = combinedRecords.filter((record) => {
    if (activeFilter === 'transactions') return record.type === 'transaction';
    if (activeFilter === 'payments') return record.type === 'payment';
    return true;
  });

  const periodLabel = `${MONTHS[selectedMonth - 1]} ${selectedYear}`;

  return (
    <div
      className={`customer-portal ${darkMode ? 'dark-mode' : ''} ${refreshing ? 'is-refreshing' : ''}`}
      dir="rtl"
      aria-busy={refreshing}
    >
      <div ref={topRef}></div>

      {refreshing && (
        <div className="refresh-indicator" role="status" aria-live="polite">
          <RefreshCw size={15} className="animate-spin" /> جاري التحديث...
        </div>
      )}

      <button
        type="button"
        className={`scroll-button ${scrollDirection}`}
        onClick={handleScrollButtonClick}
        title={scrollDirection === 'down' ? 'انتقال للأسفل' : 'انتقال للأعلى'}
        aria-label={scrollDirection === 'down' ? 'انتقال للأسفل' : 'انتقال للأعلى'}
      >
        {scrollDirection === 'down' ? <ArrowDown size={20} /> : <ArrowUp size={20} />}
      </button>

      <button
        type="button"
        className="dark-mode-toggle-floating"
        onClick={toggleDarkMode}
        title={darkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
        aria-label={darkMode ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
        aria-pressed={darkMode}
      >
        {darkMode ? <Sun size={22} /> : <Moon size={22} />}
      </button>

      {showModal && selectedRecord && (
        <div
          className="modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div
            className="modal-content"
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-modal-title"
          >
            <div className="modal-header">
              <h3 id="record-modal-title">
                تفاصيل {selectedRecord.type === 'transaction' ? 'المعاملة' : 'الدفعة'}
              </h3>
              <button
                type="button"
                className="close-button"
                onClick={closeModal}
                aria-label="إغلاق النافذة"
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              {selectedRecord.type === 'transaction' ? (
                <div className="transaction-details">
                  <div className="detail-row">
                    <span className="label">التاريخ:</span>
                    <span className="value">{formatDate(selectedRecord.date)}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">نوع المعاملة:</span>
                    <span className="value">
                      {selectedRecord.data.type === 'sale' ? 'شراء / فاتورة' : 'مرتجع'}
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="label">اسم الصنف:</span>
                    <span className="value font-bold">
                      {selectedRecord.data.products?.name || selectedRecord.data.item || '—'}
                    </span>
                  </div>
                  {selectedRecord.data.quantity && (
                    <div className="detail-row">
                      <span className="label">الكمية:</span>
                      <span className="value">{selectedRecord.data.quantity}</span>
                    </div>
                  )}
                  {selectedRecord.data.price && (
                    <div className="detail-row">
                      <span className="label">سعر الوحدة:</span>
                      <span className="value">
                        {formatMoney(selectedRecord.data.price)} ج.م
                      </span>
                    </div>
                  )}
                  <div className="detail-row total">
                    <span className="label">الإجمالي:</span>
                    <span className="value amount-sale">
                      {formatMoney(Math.abs(Number(selectedRecord.data.total)))} ج.م
                    </span>
                  </div>
                  {selectedRecord.data.time && (
                    <div className="detail-row">
                      <span className="label">الوقت:</span>
                      <span className="value">{selectedRecord.data.time}</span>
                    </div>
                  )}
                  {selectedRecord.data.notes && (
                    <div className="detail-row">
                      <span className="label">ملاحظات:</span>
                      <span className="value">{selectedRecord.data.notes}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="payment-details">
                  <div className="detail-row">
                    <span className="label">التاريخ:</span>
                    <span className="value">{formatDate(selectedRecord.date)}</span>
                  </div>
                  <div className="detail-row">
                    <span className="label">طريقة الدفع:</span>
                    <span className="value">
                      {paymentMethodLabel(selectedRecord.data.payment_method)}
                    </span>
                  </div>
                  <div className="detail-row total">
                    <span className="label">المبلغ المدفوع:</span>
                    <span className="value amount-payment">
                      {formatMoney(selectedRecord.data.amount)} ج.م
                    </span>
                  </div>
                  {selectedRecord.data.time && (
                    <div className="detail-row">
                      <span className="label">الوقت:</span>
                      <span className="value">{selectedRecord.data.time}</span>
                    </div>
                  )}
                  {selectedRecord.data.notes && (
                    <div className="detail-row">
                      <span className="label">ملاحظات:</span>
                      <span className="value">{selectedRecord.data.notes}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" onClick={closeModal} className="btn btn-primary">
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="portal-header">
        <div className="portal-header-top">
          <div className="customer-avatar-badge" aria-hidden="true">
            <UserCheck size={26} />
          </div>
          <div className="portal-header-titles">
            <h1>كشف حساب: {customer?.name}</h1>
            <p className="portal-subtitle">بوابة متابعة الحسابات والمدفوعات</p>
          </div>
          <div className="portal-header-actions">
            <button
              type="button"
              className="header-action-btn"
              onClick={() => window.print()}
              title="طباعة كشف الحساب"
              aria-label="طباعة كشف الحساب"
            >
              <Printer size={19} />
            </button>
            <button
              type="button"
              className="dark-mode-toggle-header"
              onClick={toggleDarkMode}
              title={darkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
              aria-label={darkMode ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
              aria-pressed={darkMode}
            >
              {darkMode ? <Sun size={19} /> : <Moon size={19} />}
            </button>
          </div>
        </div>

        <div className="customer-info-bar">
          {customer?.phone && (
            <div className="info-chip">
              <Phone size={15} />
              <span dir="ltr">{customer.phone}</span>
            </div>
          )}
          <div className="info-chip">
            <Calendar size={15} />
            <span>عرض شهر: {periodLabel}</span>
          </div>
        </div>
      </header>

      {error && customer && (
        <div className="portal-alert" role="alert">
          <span>{error}</span>
          <button type="button" onClick={loadCustomerData}>
            إعادة المحاولة
          </button>
        </div>
      )}

      <section className="filters-section" aria-label="تصفية كشف الحساب">
        <div className="filters-row">
          <div className="date-selectors">
            <div className="select-wrapper">
              <label className="sr-only" htmlFor="statement-month">الشهر</label>
              <select
                id="statement-month"
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(parseInt(event.target.value, 10))}
              >
                {MONTHS.map((month, index) => (
                  <option key={month} value={index + 1}>
                    {month}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="select-arrow" aria-hidden="true" />
            </div>

            <div className="select-wrapper">
              <label className="sr-only" htmlFor="statement-year">السنة</label>
              <select
                id="statement-year"
                value={selectedYear}
                onChange={(event) => setSelectedYear(parseInt(event.target.value, 10))}
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="select-arrow" aria-hidden="true" />
            </div>
          </div>

          <div className="filter-buttons" role="group" aria-label="نوع العمليات">
            {[
              { id: 'all', label: 'الكل', Icon: Layers },
              { id: 'transactions', label: 'المعاملات', Icon: Receipt },
              { id: 'payments', label: 'المدفوعات', Icon: CreditCard },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`filter-btn ${activeFilter === id ? 'active' : ''}`}
                onClick={() => setActiveFilter(id)}
                aria-pressed={activeFilter === id}
              >
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadCustomerData}
            className="refresh-btn"
            title="تحديث"
            disabled={refreshing}
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'تحديث...' : 'تحديث'}</span>
          </button>
        </div>
      </section>

      <div className={`current-balance-card ${totalBalance > 0 ? 'debt-glow' : totalBalance < 0 ? 'credit-glow' : 'clear-glow'}`}>
        <div className="balance-card-inner">
          <div className="balance-icon-wrap">
            <Wallet size={30} />
          </div>
          <div className="balance-content">
            <span className="balance-title">الرصيد المستحق حتى نهاية {periodLabel}</span>
            <div className="balance-amount-display">
              <strong>{formatMoney(Math.abs(totalBalance))}</strong>
              <small>جنيهاً {totalBalance > 0 ? '(عليك)' : totalBalance < 0 ? '(لك)' : '(خالص)'}</small>
            </div>
            {previousBalance !== 0 && (
              <span className="balance-previous">
                يشمل رصيداً سابقاً {previousBalance > 0 ? 'مستحقاً' : 'دائناً'}:{' '}
                {formatMoney(Math.abs(previousBalance))} ج.م
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="month-summary-grid" aria-label="ملخص الشهر">
        <div className="summary-card sales">
          <div className="summary-icon">
            <ShoppingBag size={20} />
          </div>
          <div className="summary-text">
            <span>المشتريات</span>
            <strong>{formatMoney(totalSales)} <small>ج.م</small></strong>
          </div>
        </div>

        <div className="summary-card returns">
          <div className="summary-icon">
            <Receipt size={20} />
          </div>
          <div className="summary-text">
            <span>المرتجعات</span>
            <strong>{formatMoney(totalReturns)} <small>ج.م</small></strong>
          </div>
        </div>

        <div className="summary-card payments">
          <div className="summary-icon">
            <CreditCard size={20} />
          </div>
          <div className="summary-text">
            <span>المدفوعات</span>
            <strong>{formatMoney(totalPayments)} <small>ج.م</small></strong>
          </div>
        </div>

        <div className={`summary-card net ${monthNet > 0 ? 'positive' : monthNet < 0 ? 'negative' : 'zero'}`}>
          <div className="summary-icon">
            <Layers size={20} />
          </div>
          <div className="summary-text">
            <span>صافي الشهر</span>
            <strong>{formatMoney(Math.abs(monthNet))} <small>ج.م</small></strong>
            <span className="summary-hint">
              {monthNet > 0 ? 'مستحق عليك' : monthNet < 0 ? 'رصيد لصالحك' : 'لا يوجد فرق'}
            </span>
          </div>
        </div>
      </div>

      <div ref={transactionsRef} className="transactions-section">
        <div className="section-title-wrap">
          <h2>
            سجل العمليات لشهر {MONTHS[selectedMonth - 1]}
            <span className="record-count">{filteredRecords.length}</span>
          </h2>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="no-data-card">
            <Receipt size={40} className="empty-icon" />
            <p>لا توجد معاملات أو مدفوعات مسجلة لهذا الشهر</p>
          </div>
        ) : (
          <div className="horizontal-cards">
            {filteredRecords.map((record) => {
              const runningBalance = balanceByRecordId.get(record.id) ?? previousBalance;
              const isSale = record.type === 'transaction' && record.data.type === 'sale';
              const isPayment = record.type === 'payment';

              return (
                <button
                  type="button"
                  key={record.id}
                  className={`horizontal-card ${record.type} ${record.data.type || ''}`}
                  onClick={() => openRecordDetails(record)}
                >
                  <div className="card-left">
                    <div className="date-type">
                      <span className="date-badge">
                        <Clock size={12} className="inline ml-1" />
                        {formatDate(record.date)} {record.data.time || ''}
                      </span>
                      <span className={`type-badge ${isPayment ? 'payment-tag' : isSale ? 'sale-tag' : 'return-tag'}`}>
                        {isPayment ? (
                          <>
                            <CreditCard size={12} className="inline ml-1" /> دفعة سداد
                          </>
                        ) : isSale ? (
                          <>
                            <ShoppingBag size={12} className="inline ml-1" /> شراء
                          </>
                        ) : (
                          'مرتجع'
                        )}
                      </span>
                    </div>

                    <div className="details">
                      {record.type === 'transaction' ? (
                        <>
                          <span className="product-name">
                            {record.data.products?.name || record.data.item || 'صنف غير محدد'}
                          </span>
                          {record.data.quantity && (
                            <span className="quantity-price">
                              ({record.data.quantity} × {formatMoney(record.data.price)})
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="payment-method">
                          {paymentMethodLabel(record.data.payment_method)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="card-right">
                    <div className="amount-section">
                      <span className={`amount ${isSale ? 'text-red' : 'text-green'}`}>
                        {isSale ? '+' : '-'}{formatMoney(Math.abs(record.amount))}
                      </span>
                    </div>
                    <div className="balance-section">
                      <span className="balance-sub">
                        الرصيد: {formatMoney(runningBalance)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <footer className="portal-footer">
        <p>© {new Date().getFullYear()} نظام نُمو • جميع الحقوق محفوظة</p>
      </footer>
    </div>
  );
};

export default CustomerPortal;
