/*
 * ui-icons.js
 * مكتبة أيقونات موحدة (SVG Sprite) لصفحات النظام.
 * تُحمّل بعد <body> مباشرة قبل بقية المحتوى، فتصبح كل الأيقونات متاحة
 * عبر: <svg class="ui-icon"><use href="#i-name"></use></svg>
 */
(function () {
  if (document.getElementById('ui-icon-sprite')) return;

  var style = document.createElement('style');
  style.id = 'ui-icon-styles';
  style.textContent = [
    '.ui-icon{width:1.08em;height:1.08em;display:inline-block;vertical-align:-0.16em;fill:none;',
    'stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;',
    'margin-inline-end:.42em;flex:0 0 auto}',
    '.ui-icon.only{margin-inline-end:0}',
    'button .ui-icon{pointer-events:none}',
    '.scroll-buttons .ui-icon{width:22px;height:22px;margin:0}',
    '.stat-icon .ui-icon{width:1em;height:1em;margin:0}',
    '.floating-actions .ui-icon{width:1.35em;height:1.35em;margin:0}',
    '.connection-status::before{content:"";display:inline-block;width:7px;height:7px;',
    'margin-inline-end:6px;border-radius:50%;background:currentColor;opacity:.85;vertical-align:middle}'
  ].join('');

  var sprite = document.createElement('div');
  sprite.innerHTML = [
    '<svg id="ui-icon-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"',
    ' style="position:absolute;width:0;height:0;overflow:hidden">',
    symbol('i-home', '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>'),
    symbol('i-box', '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>'),
    symbol('i-users', '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
    symbol('i-user', '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
    symbol('i-chart', '<path d="M3 3v18h18"/><path d="M7 15v3"/><path d="M12 10v8"/><path d="M17 6v12"/>'),
    symbol('i-bell', '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'),
    symbol('i-search', '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
    symbol('i-plus', '<path d="M5 12h14"/><path d="M12 5v14"/>'),
    symbol('i-calendar', '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>'),
    symbol('i-cart', '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>'),
    symbol('i-card', '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>'),
    symbol('i-receipt', '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/>'),
    symbol('i-pin', '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z"/>'),
    symbol('i-alert', '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
    symbol('i-pencil', '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>'),
    symbol('i-trash', '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>'),
    symbol('i-printer', '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    symbol('i-save', '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/>'),
    symbol('i-check', '<circle cx="12" cy="12" r="10"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>'),
    symbol('i-info', '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
    symbol('i-x', '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    symbol('i-refresh', '<path d="M3 12a9 9 0 0 1 15.5-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.4L3 16"/><path d="M3 21v-5h5"/>'),
    symbol('i-arrow-up', '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>'),
    symbol('i-arrow-down', '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>'),
    symbol('i-arrow-right', '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
    symbol('i-undo', '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    symbol('i-cash', '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01"/><path d="M18 12h.01"/>'),
    symbol('i-lock', '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
    symbol('i-note', '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h4"/>'),
    symbol('i-file', '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h8"/>'),
    symbol('i-download', '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>'),
    symbol('i-restore', '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
    symbol('i-trend', '<path d="m3 17 6-6 4 4 8-8"/><path d="M17 7h4v4"/>'),
    symbol('i-flame', '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'),
    symbol('i-snow', '<path d="M12 2v20"/><path d="m17 5-5 5-5-5"/><path d="m17 19-5-5-5 5"/><path d="M2 12h20"/><path d="m5 17 5-5-5-5"/><path d="m19 17-5-5 5-5"/>'),
    symbol('i-database', '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>'),
    symbol('i-logout', '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'),
    symbol('i-clock', '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
    '</svg>'
  ].join('');

  function symbol(id, inner) {
    return '<symbol id="' + id + '" viewBox="0 0 24 24">' + inner + '</symbol>';
  }

  var head = document.head || document.getElementsByTagName('head')[0];
  head.appendChild(style);
  document.body.insertBefore(sprite.firstChild, document.body.firstChild);
})();
