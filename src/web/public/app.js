function escHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function fmtUptime(sec) {
  const total = Math.max(0, Number(sec) || 0);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}

function fmtDate(val) {
  if (!val) return '—';
  const d = typeof val === 'number' ? new Date(val > 1e12 ? val : val * 1000) : new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function refreshIcons() {
  requestAnimationFrame(() => {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  });
}

function showToast(msg, typeOrIsError = false) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const type = typeof typeOrIsError === 'boolean'
    ? (typeOrIsError ? 'error' : 'success')
    : (typeOrIsError || 'success');

  const palettes = {
    success: {
      wrap: 'bg-[#17241D]/95 border-emerald-500/40 text-emerald-100',
      icon: 'text-emerald-400',
      svg: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"/></svg>',
    },
    error: {
      wrap: 'bg-[#28161A]/95 border-rose-500/45 text-rose-100',
      icon: 'text-rose-400',
      svg: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"/></svg>',
    },
    info: {
      wrap: 'bg-[#1D1F2E]/95 border-amber-400/40 text-amber-50',
      icon: 'text-amber-400',
      svg: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z"/></svg>',
    },
  };

  const style = palettes[type] || palettes.success;
  const toast = document.createElement('div');
  toast.setAttribute('role', 'status');
  toast.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border backdrop-blur-md shadow-2xl text-sm font-medium transition-all duration-200 translate-y-2 opacity-0 max-w-sm ${style.wrap}`;
  toast.innerHTML = `<span class="${style.icon}">${style.svg}</span><span class="flex-1 leading-snug">${escHtml(msg)}</span>`;

  container.appendChild(toast);
  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  });

  setTimeout(() => {
    toast.classList.add('translate-y-2', 'opacity-0');
    setTimeout(() => toast.remove(), 220);
  }, 3400);
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (res.status === 401) {
    window.location.href = '/login';
    throw new Error('Phiên đăng nhập hết hạn');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi HTTP ${res.status}`);
  return data;
}

function appShell() {
  return {
    sidebarOpen: false,
    sidebarCollapsed: localStorage.getItem('tc_sidebar_collapsed') === '1',
    statusLoading: false,
    bot: {
      online: false,
      tag: 'Đang kết nối...',
      avatarUrl: null,
      uptimeSeconds: 0,
      memoryMb: 0,
      heapMb: 0,
      cpuSeconds: 0,
      memberCount: 0,
      pendingReminders: 0,
      aiContextChannels: 0,
      music: null,
      topXp: [],
    },
    _pollTimer: null,

    init() {
      refreshIcons();
      this.fetchStatus();
      this._pollTimer = setInterval(() => {
        if (!document.hidden) this.fetchStatus();
      }, 15000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.fetchStatus();
      });
      window.addEventListener('bot:refresh-status', () => this.fetchStatus());
    },

    toggleCollapse() {
      this.sidebarCollapsed = !this.sidebarCollapsed;
      localStorage.setItem('tc_sidebar_collapsed', this.sidebarCollapsed ? '1' : '0');
      refreshIcons();
    },

    async fetchStatus() {
      this.statusLoading = true;
      try {
        const data = await apiFetch('/api/bot-status');
        this.bot = { ...this.bot, ...data };
        window.dispatchEvent(new CustomEvent('bot:status-updated', { detail: data }));
      } catch {
        // Keep last known status silently in background polling
      } finally {
        this.statusLoading = false;
        refreshIcons();
      }
    },

    formatUptime(sec) {
      return fmtUptime(sec);
    },
  };
}
