// src/ErrorBoundary.jsx — prevents a runtime error from leaving a blank page
import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Unhandled UI error:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="app-crash" dir="rtl">
        <div className="app-crash-card">
          <div className="app-crash-icon">!</div>
          <h1>حدث خطأ غير متوقع</h1>
          <p>يمكنك إعادة تحميل الصفحة للمتابعة. إذا تكرر الخطأ، تواصل مع الدعم.</p>
          <button type="button" onClick={() => window.location.reload()}>
            إعادة تحميل الصفحة
          </button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
