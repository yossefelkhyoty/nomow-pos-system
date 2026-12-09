/* ui-select.js — قائمة اختيار مخصّصة أنيقة مع الحفاظ على عنصر select الأصلي */
(function () {
  if (window.UISelect) return;

  const style = document.createElement('style');
  style.id = 'ui-select-styles';
  style.textContent = `
    .ui-select-menu {
      position: fixed;
      z-index: 12000;
      display: block;
      direction: rtl;
      padding: 6px;
      max-height: 300px;
      overflow-y: auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 18px 40px rgba(15, 23, 42, 0.18), 0 2px 8px rgba(15, 23, 42, 0.08);
      font-family: var(--nm-font, 'IBM Plex Sans Arabic', sans-serif);
      animation: uiSelectIn 0.14s ease-out;
    }
    @keyframes uiSelectIn {
      from { opacity: 0; transform: translateY(-4px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .ui-select-option {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      margin: 0;
      padding: 9px 12px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: #334155;
      font-family: inherit;
      font-size: 0.92rem;
      font-weight: 600;
      text-align: right;
      cursor: pointer;
      box-shadow: none;
      white-space: nowrap;
    }
    .ui-select-option:hover {
      background: #f1f5f9;
      color: #0f172a;
      transform: none;
      box-shadow: none;
    }
    .ui-select-option.selected {
      background: rgba(15, 118, 110, 0.1);
      color: #0f766e;
      font-weight: 800;
    }
    .ui-select-option.selected::after {
      content: "";
      width: 7px;
      height: 7px;
      flex: 0 0 auto;
      border-radius: 50%;
      background: #0f766e;
    }
  `;
  document.head.appendChild(style);

  let menu = null;
  let activeSelect = null;

  function closeMenu() {
    if (menu) {
      menu.remove();
      menu = null;
    }
    if (activeSelect) {
      activeSelect.setAttribute('aria-expanded', 'false');
      activeSelect = null;
    }
  }

  function buildMenu(select) {
    const panel = document.createElement('div');
    panel.className = 'ui-select-menu';
    panel.setAttribute('role', 'listbox');

    Array.from(select.options).forEach(function (opt) {
      if (opt.hidden || opt.disabled) return;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ui-select-option' + (opt.selected ? ' selected' : '');
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', opt.selected ? 'true' : 'false');
      item.textContent = String(opt.textContent || '').trim();

      item.addEventListener('click', function () {
        if (select.value !== opt.value) {
          select.value = opt.value;
          select.dispatchEvent(new Event('input', { bubbles: true }));
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        closeMenu();
        select.focus();
      });

      panel.appendChild(item);
    });

    return panel;
  }

  function positionMenu(select) {
    if (!menu || !select) return;
    const rect = select.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      closeMenu();
      return;
    }

    const gap = 6;
    const width = Math.round(rect.width);
    const height = menu.offsetHeight;

    let top = rect.bottom + gap;
    if (top + height > window.innerHeight - 8 && rect.top - gap - height > 8) {
      top = rect.top - gap - height;
    }

    menu.style.width = width + 'px';
    menu.style.top = Math.round(top) + 'px';
    menu.style.left = Math.round(Math.min(Math.max(8, rect.left), window.innerWidth - width - 8)) + 'px';
  }

  function openMenu(select) {
    if (!select || select.disabled || select.multiple) return;
    if (activeSelect === select && menu) {
      closeMenu();
      return;
    }

    closeMenu();
    activeSelect = select;
    menu = buildMenu(select);
    document.body.appendChild(menu);
    select.setAttribute('aria-expanded', 'true');
    positionMenu(select);

    const selected = menu.querySelector('.ui-select-option.selected');
    if (selected) selected.scrollIntoView({ block: 'nearest' });
  }

  function initSelect(select) {
    if (select._uiSelectReady || select.multiple) return;
    select._uiSelectReady = true;
    select.setAttribute('aria-haspopup', 'listbox');
    select.setAttribute('aria-expanded', 'false');

    select.addEventListener('mousedown', function (event) {
      if (event.button !== 0) return;
      event.preventDefault();
      select.focus();
      openMenu(select);
    });

    select.addEventListener('keydown', function (event) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].indexOf(event.key) !== -1) {
        event.preventDefault();
        openMenu(select);
      } else if (event.key === 'Escape') {
        closeMenu();
      }
    });
  }

  document.addEventListener('mousedown', function (event) {
    if (menu && menu.contains(event.target)) return;
    if (event.target === activeSelect) return;
    closeMenu();
  }, true);

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeMenu();
  });

  window.addEventListener('resize', closeMenu);
  window.addEventListener('scroll', function (event) {
    const target = event.target;
    // تمرير داخل القائمة نفسها لا يؤثر
    if (menu && target && target.nodeType === 1 && (target === menu || menu.contains(target))) return;
    // بدل الإغلاق: أعد تثبيت القائمة أسفل العنصر أثناء تمرير الصفحة
    if (menu && activeSelect) positionMenu(activeSelect);
    else closeMenu();
  }, true);

  function initAll() {
    document.querySelectorAll('select').forEach(initSelect);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }

  window.UISelect = { close: closeMenu, initAll: initAll };
})();
