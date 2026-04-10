// ===== Outlook Vacation Filter =====
// OWAのカレンダー月間ビューで「vacation」を含む予定だけを表示する

(function () {
  'use strict';

  const DEFAULT_KEYWORD = '休';
  let keyword = DEFAULT_KEYWORD;
  let isActive = false;
  let observer = null;

  // ストレージからキーワードを読み込む
  chrome.storage.sync.get({ keyword: DEFAULT_KEYWORD }, function(data) {
    keyword = data.keyword;
  });

  // ポップアップからキーワードが変更されたら即反映
  chrome.storage.onChanged.addListener(function(changes) {
    if (changes.keyword) {
      keyword = changes.keyword.newValue || DEFAULT_KEYWORD;
      if (isActive) applyFilter();
    }
  });

  // ----------------------------
  // 予定要素を探して絞り込む
  // ----------------------------
  function matchesKeyword(title) {
    // カンマ区切りでOR検索（「MTG,定例」→ どちらかを含めばヒット）
    var words = keyword.split(',');
    for (var i = 0; i < words.length; i++) {
      var w = words[i].trim();
      if (w && title.includes(w)) return true;
    }
    return false;
  }

  function getEventTitle(el) {
    // 新しいOutlookではtitle属性にイベントタイトルが入る
    // aria-labelは「タイトル、時間、日付、詳細...」の形式
    const title = el.getAttribute('title') || '';
    if (title) return title.split('\n')[0];
    const ariaLabel = el.getAttribute('aria-label') || '';
    if (ariaLabel) return ariaLabel.split('\u3001')[0];
    return el.textContent || '';
  }


  function applyFilter() {
    const events = findCalendarEvents();
    events.forEach(el => {
      const title = getEventTitle(el);
      if (matchesKeyword(title)) {
        el.style.removeProperty('opacity');
        el.style.removeProperty('filter');
        el.style.removeProperty('pointer-events');
        el.dataset.vacationVisible = 'true';
      } else {
        el.style.opacity = '0.08';
        el.style.filter = 'grayscale(100%)';
        el.style.pointerEvents = 'none';
        el.dataset.vacationVisible = 'false';
      }
    });
  }

  function removeFilter() {
    const events = findCalendarEvents();
    events.forEach(el => {
      el.style.removeProperty('opacity');
      el.style.removeProperty('filter');
      el.style.removeProperty('pointer-events');
      delete el.dataset.vacationVisible;
    });
  }

  // OWAのカレンダーイベント要素を取得
  // 複数のセレクタパターンに対応（OWAはバージョンで変わるため）
  function findCalendarEvents() {
    const selectors = [
      // モダンOWA
      '[class*="eventItem"]',
      '[class*="calendarEvent"]',
      '[class*="EventItem"]',
      '[class*="CalendarEvent"]',
      // aria属性
      '[role="button"][aria-label]',
      // data属性
      '[data-is-focusable="true"]',
    ];

    let found = new Set();

    selectors.forEach(sel => {
      try {
        document.querySelectorAll(sel).forEach(el => {
          // カレンダーグリッド内かつ短いテキストのもの（予定タイトルっぽい）
          if (isLikelyCalendarEvent(el)) {
            found.add(el);
          }
        });
      } catch (e) {
          // セレクタ非対応時はスキップ（OWAバージョン差異の吸収）
          console.debug('[Vacation Filter] セレクタスキップ:', sel, e.message);
        }    });

    // フォールバック: カレンダーグリッド内の小さなbutton/div要素
    if (found.size === 0) {
      document.querySelectorAll('button, [role="button"]').forEach(el => {
        if (isLikelyCalendarEvent(el)) {
          found.add(el);
        }
      });
    }

    return Array.from(found);
  }

  function isLikelyCalendarEvent(el) {
    // カレンダー関連のコンテナ内にあるか
    const inCalendar = el.closest(
      '[class*="calendar"], [class*="Calendar"], [id*="calendar"], [id*="Calendar"], [role="grid"], [role="gridcell"]'
    );
    if (!inCalendar) return false;

    // aria-labelがあればイベント要素として信頼する（新しいOutlook対応）
    const ariaLabel = el.getAttribute('aria-label') || '';
    if (ariaLabel) return true;

    const text = (el.textContent || '').trim();
    // テキストが空か長すぎる場合はスキップ
    if (!text || text.length > 200) return false;

    // 時刻だけのものはスキップ
    if (/^\d{1,2}:\d{2}$/.test(text)) return false;

    // 日付数字だけはスキップ
    if (/^\d{1,2}$/.test(text)) return false;

    return true;
  }

  // ----------------------------
  // フローティングボタンを挿入
  // ----------------------------
  function insertToggleButton() {
    if (document.getElementById('vacation-filter-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'vacation-filter-btn';
    btn.textContent = 'Vacation Filter OFF';
    btn.title = 'Filter calendar events by keyword';

    Object.assign(btn.style, {
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      zIndex: '99999',
      padding: '10px 18px',
      borderRadius: '24px',
      border: '2px solid #0078d4',
      background: '#ffffff',
      color: '#0078d4',
      fontWeight: '700',
      fontSize: '13px',
      cursor: 'pointer',
      boxShadow: '0 4px 16px rgba(0,120,212,0.2)',
      transition: 'all 0.2s ease',
      fontFamily: 'Segoe UI, sans-serif',
      letterSpacing: '0.03em',
      userSelect: 'none',
    });

    btn.addEventListener('mouseenter', () => {
      btn.style.boxShadow = '0 6px 20px rgba(0,120,212,0.35)';
      btn.style.transform = 'translateY(-1px)';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.boxShadow = '0 4px 16px rgba(0,120,212,0.2)';
      btn.style.transform = '';
    });

    btn.addEventListener('click', toggleFilter);
    document.body.appendChild(btn);
    updateButtonState(btn);
  }

  function updateButtonState(btn) {
    btn = btn || document.getElementById('vacation-filter-btn');
    if (!btn) return;
    if (isActive) {
      btn.textContent = 'Vacation Filter ON';
      btn.style.background = '#0078d4';
      btn.style.color = '#ffffff';
    } else {
      btn.textContent = 'Vacation Filter OFF';
      btn.style.background = '#ffffff';
      btn.style.color = '#0078d4';
    }
  }

  function toggleFilter() {
    isActive = !isActive;
    if (isActive) {
      applyFilter();
      startObserver();
    } else {
      removeFilter();
      stopObserver();
    }
    updateButtonState();
  }

  // ----------------------------
  // MutationObserver: ページ変化に追従
  // ----------------------------
  function startObserver() {
    if (observer) return;
    observer = new MutationObserver(() => {
      if (isActive) applyFilter();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }

  // ----------------------------
  // カレンダーページ検出して起動
  // ----------------------------
  function isCalendarPage() {
    return (
      location.href.includes('/calendar') ||
      location.href.includes('Calendar') ||
      document.title.toLowerCase().includes('calendar') ||
      !!document.querySelector('[class*="calendar"], [class*="Calendar"]')
    );
  }

  function init() {
    if (isCalendarPage()) {
      insertToggleButton();
    }
  }

  // SPAのルート変化に対応
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(init, 1500);
    }
  }).observe(document.body, { childList: true, subtree: true });

  // 初回
  setTimeout(init, 2000);
})();
