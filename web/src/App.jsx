/* src/App.jsx */

import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import CustomerPortal from './CustomerPortal';
import AdminApp from './AdminApp.jsx';
import './App.css';

function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <div className="App">
        <Routes>
          <Route path="/customer" element={<CustomerPortal />} />
          <Route path="/customer/:customerSlug" element={<CustomerPortal />} />
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/" element={<AdminApp />} />
          <Route path="*" element={<AdminApp />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
