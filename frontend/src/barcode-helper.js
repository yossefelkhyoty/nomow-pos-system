// Barcode & Sticker Helper — باركود وملصقات الطباعة

/**
 * طباعة باركود (1D) كاستيكر
 * @param {Object} product - بيانات المنتج
 */
function printBarcodeSticker(product) {
  const printWindow = window.open('', '_blank');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="UTF-8">
      <title>استيكر - ${product.name}</title>
      <style>
        @media print {
          @page {
            size: 38mm 25mm;
            margin: 0;
          }
          body { margin: 0; padding: 0; }
        }
        body {
          font-family: 'Arial', sans-serif;
          text-align: center;
          padding: 0.5mm;
          margin: 0;
          width: 38mm;
          height: 25mm;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          box-sizing: border-box;
          overflow: hidden;
        }
        #barcode {
          width: 100%;
          max-height: 11mm;
          margin-bottom: 0.5mm;
        }
        .serial-number {
          font-size: 14px;
          font-weight: bold;
          margin: 0.5mm 0;
        }
        .date-text {
          font-size: 11px;
          font-weight: bold;
          margin: 0.5mm 0;
        }
        .product-name {
          font-size: 12px;
          font-weight: bold;
          margin: 0.5mm 0 0 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          width: 100%;
        }
      </style>
    </head>
    <body>
      <svg id="barcode"></svg>
      <div class="serial-number" id="serialText"></div>
      <div class="product-name">${product.name}</div>
      <div class="date-text" id="dateText"></div>

      <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
      <script>
        (function() {
          const product = ${JSON.stringify(product)};
          const serial = (product.serial_number || "").trim();
          const productName = product.name || "منتج";
          
          window.onload = function() {
            if (!serial) {
              document.body.innerHTML = '<div style="color: red; padding: 20px;"><h3>خطأ: لا يوجد رقم تسلسلي (Serial) لهذا الصنف</h3><button onclick="window.close()">إغلاق</button></div>';
              return;
            }

            try {
              if (typeof JsBarcode === 'undefined') {
                throw new Error("لم يتم تحميل مكتبة الباركود (JsBarcode). تأكد من وجود اتصال بالإنترنت.");
              }

              JsBarcode("#barcode", serial, {
                format: "CODE128",
                width: 1.5,
                height: 35,
                displayValue: false,
                margin: 1
              });

              // عرض السيريال نمبر والتاريخ
              const today = new Date();
              const dateStr = today.getFullYear() + '/' + 
                             String(today.getMonth() + 1).padStart(2, '0') + '/' + 
                             String(today.getDate()).padStart(2, '0');
              
              document.getElementById('serialText').textContent = serial;
              document.getElementById('dateText').textContent = dateStr;

              setTimeout(() => {
                window.print();
                setTimeout(() => window.close(), 1000);
              }, 500);
            } catch (e) {
              console.error("Barcode Generation Error:", e);
              document.body.innerHTML = \`
                <div style="color: red; padding: 20px; text-align: right;" dir="rtl">
                  <h3>خطأ في إنشاء الباركود</h3>
                  <p>صنف: \${productName}</p>
                  <p>سيريال: \${serial}</p>
                  <p>التفاصيل: \${e.message || e}</p>
                  <button onclick="window.close()" style="padding: 10px; margin-top: 10px;">إغلاق</button>
                </div>
              \`;
            }
          };
        })();
      </script>
    </body>
    </html>
  `);

  printWindow.document.close();
}

/**
 * طباعة استيكر العميل مع بيانات المحل
 * @param {string} customerName - اسم العميل
 * @param {string} shopOwner - اسم صاحب المحل
 * @param {string} shopName - اسم المحل
 */
function printCustomerSticker(customerName, shopOwner, shopName) {
  const printWindow = window.open('', '_blank');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="UTF-8">
      <title>استيكر عميل</title>
      <style>
        @media print {
          @page {
            size: 38mm 25mm;
            margin: 0;
          }
          body { margin: 0; padding: 0; }
        }
        body {
          font-family: 'Arial', sans-serif;
          text-align: right;
          padding: 1mm;
          margin: 0;
          width: 38mm;
          height: 25mm;
          display: flex;
          flex-direction: column;
          justify-content: center;
          box-sizing: border-box;
          overflow: hidden;
        }
        .line {
          font-size: 14px;
          font-weight: bold;
          white-space: nowrap;
          margin: 1mm 0;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <div class="line">اسم العميل: ${customerName}</div>
      <div class="line">اسم المحل: ${shopName}</div>
      <script>
        window.onload = function() {
          window.print();
          setTimeout(() => window.close(), 1000);
        };
      </script>
    </body>
    </html>
  `);

  printWindow.document.close();
}

/**
 * طباعة استيكر استلام (صيانة/عطل)
 * @param {Object} data - بيانات الاستلام
 */
function printReceiptSticker(data) {
  const printWindow = window.open('', '_blank');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="UTF-8">
      <title>استيكر استلام</title>
      <style>
        @media print {
          @page {
            size: 38mm 25mm;
            margin: 0;
          }
          body { margin: 0; padding: 0; }
        }
        body {
          font-family: 'Arial', sans-serif;
          width: 38mm;
          height: 25mm;
          display: flex;
          direction: rtl;
          margin: 0;
          padding: 0;
          box-sizing: border-box;
          border: 1px solid #000;
          overflow: hidden;
        }
        .main-content {
          flex: 2.8;
          display: flex;
          flex-direction: column;
          height: 100%;
        }
        .sidebar {
  flex: 1.2;
  display: flex;
  height: 100%;
  border-right: 1px solid #000;
}
  .side-row {
  display: flex;
  width: 100%;
  height: 100%;
}

.side-cell {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 900;
  border-left: 1px solid #000;
  box-sizing: border-box;
}

.side-cell:first-child {
  border-left: none;
}

.rotated-text {
  writing-mode: vertical-rl;
  transform: rotate(180deg);
  white-space: nowrap;
}

        .row {
          flex: 1;
          display: flex;
          align-items: center;
          padding: 0 4px;
          border-bottom: 1px solid #000;
          font-size: 12px;
          font-weight: 900;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .row:last-child {
          border-bottom: none;
        }
        .label {
          color: #000;
          margin-left: 2px;
          flex-shrink: 0;
        }
        .text-value {
          overflow: hidden;
          text-overflow: ellipsis;
          text-align: center;
          justify-content: center;
        }
        .store-row {
          justify-content: center;
          font-size: 14px;
          font-weight: 900;
        }
        .sidebar-box {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          border-bottom: 1px solid #000;
          font-size: 10px;
          font-weight: 900;
          padding: 2px;
          text-align: center;
        }
        .sidebar-box:last-child {
          border-bottom: none;
        }
          .password-cell {
  border-right: 1px solid #000;
}
        .rotated-text {
          writing-mode: vertical-rl;
          transform: rotate(180deg);
          white-space: nowrap;
        }
      </style>
    </head>
    <body>
      <div class="main-content">
        <div class="row store-row">${data.personName}</div>
        <div class="row store-row">${data.fault}</div>
        <div class="row store-row">${data.faultExtra}</div>
        <div class="row store-row">جداوي ستور</div>
      </div>
      <div class="sidebar">
        <div class="side-row">
          <div class="side-cell rotated-text">${data.receiveDate}</div>
          <div class="side-cell password-cell rotated-text">${data.password}</div>
        </div>
      </div>

      <script>
        window.onload = function() {
          window.print();
          setTimeout(() => window.close(), 1000);
        };
      </script>
    </body>
    </html>
  `);

  printWindow.document.close();
}
