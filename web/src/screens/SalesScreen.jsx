import React, { useState } from 'react';
import { Plus, Loader, RefreshCw, ChevronDown, TrendingUp } from 'lucide-react';
import { useFetch, useApiRequest } from '../hooks/useApi';
import { useAuth } from '../contexts/AuthContext';

const fmt = (n) => {
  if (n == null) return '—';
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000)   return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${Math.round(parseFloat(n)).toLocaleString('en-IN')}`;
};

const fmtDate = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

// ── SVG Line Graph ────────────────────────────────────────────────────────────

function RevenueLineGraph({ trend }) {
  if (!trend || trend.length < 2) return null;

  const W = 600, H = 72, PAD = 4;
  const values = trend.map(d => d.revenue);
  const max = Math.max(...values, 1);
  const pts = trend.map((d, i) => {
    const x = PAD + (i / (trend.length - 1)) * (W - PAD * 2);
    const y = H - PAD - ((d.revenue / max) * (H - PAD * 2));
    return [x, y];
  });

  const linePath = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const fillPath = `${linePath} L ${pts[pts.length - 1][0].toFixed(1)} ${H} L ${pts[0][0].toFixed(1)} ${H} Z`;

  const nonZeroDays = values.filter(v => v > 0).length;
  const avgRevenue  = nonZeroDays > 0 ? values.reduce((s, v) => s + v, 0) / nonZeroDays : 0;
  const peakIndex   = values.indexOf(max);

  // Screen readers get no information from an SVG path — summarize the trend
  // in an aria-label and expose every point via a visually-hidden table
  // (WCAG 1.1.1 non-text content needs a text equivalent, not just a caption).
  const chartSummary = `Daily revenue line chart from ${fmtDate(trend[0]?.date)} to ${fmtDate(trend[trend.length - 1]?.date)}. `
    + `Averaging ${fmt(avgRevenue)} per day across ${nonZeroDays} active day${nonZeroDays === 1 ? '' : 's'}, `
    + `peaking at ${fmt(max)} on ${fmtDate(trend[peakIndex]?.date)}.`;

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
          Daily Revenue
        </span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          avg {fmt(avgRevenue)}/day · {nonZeroDays} active days
        </span>
      </div>
      <figure style={{ background: 'var(--surface2)', borderRadius: 'var(--radius)', padding: '8px 0 0', overflow: 'hidden', border: '1px solid var(--border)', margin: 0 }}>
        {/* role="img" on just the SVG so its aria-label stands in for the picture without
            swallowing the sr-only <table> below — an ancestor role="img" would hide that from AT. */}
        <svg
          width="100%" height={H}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          style={{ display: 'block' }}
          role="img"
          aria-label={chartSummary}
        >
          <defs>
            <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={fillPath} fill="url(#salesFill)" />
          <path d={linePath} fill="none" stroke="#7c3aed" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          {pts.map(([x, y], i) => values[i] === max && (
            <circle key={i} cx={x} cy={y} r="3" fill="#7c3aed" />
          ))}
        </svg>
        <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', fontSize: 10, color: 'var(--text-muted)' }}>
          <span>{fmtDate(trend[0]?.date)}</span>
          <span>{fmtDate(trend[trend.length - 1]?.date)}</span>
        </div>
        <table className="sr-only">
          <caption>Daily revenue, {fmtDate(trend[0]?.date)} to {fmtDate(trend[trend.length - 1]?.date)}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {trend.map((d, i) => (
              <tr key={d.date || i}>
                <th scope="row">{fmtDate(d.date)}</th>
                <td>{fmt(d.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figure>
    </div>
  );
}

// ── Manual Sale Modal ─────────────────────────────────────────────────────────

function AddSaleModal({ products, onClose, onSuccess }) {
  const { post, loading } = useApiRequest();
  const [form, setForm] = useState({
    productId: '', quantity: '', price: '', date: new Date().toISOString().slice(0, 10),
    channel: 'direct', notes: '',
  });
  const [error, setError] = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const [stockWarning, setStockWarning] = useState('');

  const submitSale = async (force) => {
    setError('');
    setStockWarning('');
    if (!form.productId) { setError('Select a product'); return; }
    if (!form.quantity || +form.quantity <= 0) { setError('Enter a valid quantity'); return; }
    try {
      await post('/sales-records', {
        productId: form.productId,
        quantity: parseInt(form.quantity, 10),
        price: form.price ? parseFloat(form.price) : null,
        date: form.date,
        channel: form.channel || null,
        notes: form.notes || null,
        ...(force ? { force: true } : {}),
      });
      window.dispatchEvent(new Event('inv:mutation'));
      onSuccess();
    } catch (err) {
      if (err.data?.error === 'insufficient_stock') {
        setStockWarning(err.data.message);
        return;
      }
      setError(err.data?.error || err.message || 'Failed to record sale');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitSale(false);
  };

  const inputStyle = {
    width: '100%', padding: '9px 12px', background: 'var(--surface)',
    border: '1px solid var(--border2)', borderRadius: 'var(--radius)',
    color: 'var(--text-primary)', fontSize: 14, outline: 'none',
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-xl)', width: '100%', maxWidth: 480, boxShadow: 'var(--shadow-lg)', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Record Manual Sale</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 20, lineHeight: 1 }}>×</button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>Product</label>
            <div style={{ position: 'relative' }}>
              <select value={form.productId} onChange={e => set('productId', e.target.value)} required style={{ ...inputStyle, appearance: 'none', paddingRight: 32 }}>
                <option value="">Select product…</option>
                {(Array.isArray(products) ? products : []).map(p => (
                  <option key={p.id} value={p.id}>{p.name || p.sku || p.id}</option>
                ))}
              </select>
              <ChevronDown size={14} color="var(--text-muted)" style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>Quantity</label>
              <input type="number" min="1" value={form.quantity} onChange={e => set('quantity', e.target.value)} required placeholder="e.g. 3" style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>Sale Price (₹)</label>
              <input type="number" min="0" step="0.01" value={form.price} onChange={e => set('price', e.target.value)} placeholder="Optional" style={inputStyle} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>Date</label>
              <input type="date" value={form.date} onChange={e => set('date', e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 5 }}>Channel</label>
              <div style={{ position: 'relative' }}>
                <select value={form.channel} onChange={e => set('channel', e.target.value)} style={{ ...inputStyle, appearance: 'none', paddingRight: 32 }}>
                  <option value="direct">Direct</option>
                  <option value="instagram">Instagram</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="website">Website</option>
                  <option value="marketplace">Marketplace</option>
                  <option value="other">Other</option>
                </select>
                <ChevronDown size={14} color="var(--text-muted)" style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
              </div>
            </div>
          </div>
          {error && <div style={{ fontSize: 12, color: 'var(--danger)' }}>{error}</div>}
          {stockWarning && (
            <div style={{ fontSize: 12, color: 'var(--warning)', background: 'var(--surface2)', border: '1px solid var(--border2)', borderRadius: 'var(--radius)', padding: 10 }}>
              {stockWarning} Is your stock count out of date?
              <div style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-ghost" disabled={loading} onClick={() => submitSale(true)}>Record anyway</button>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} style={{ flex: 1, justifyContent: 'center' }}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading} style={{ flex: 2, justifyContent: 'center' }}>
              {loading ? <Loader size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : 'Record Sale'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────

const PERIOD_OPTIONS = [
  { label: '7d',  value: 7 },
  { label: '30d', value: 30 },
  { label: '90d', value: 90 },
];

function OrderDetailPanel({ platformOrderId, onClose }) {
  const { data: order, loading, error } = useFetch(
    platformOrderId ? `/analytics/orders/${encodeURIComponent(platformOrderId)}` : null
  );

  const statusColor = {
    delivered: 'var(--success)', refunded: 'var(--danger)',
    cancelled: 'var(--warning)', shipped: 'var(--accent)',
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 400, animation: 'fadeIn 0.15s ease' }}
      />
      {/* Panel */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, width: 380,
        background: 'var(--surface)', borderLeft: '1px solid var(--border)',
        zIndex: 401, display: 'flex', flexDirection: 'column',
        animation: 'slideInRight 0.2s ease',
        boxShadow: 'var(--shadow-lg)',
      }}>
        <style>{`@keyframes slideInRight { from { transform: translateX(100%) } to { transform: translateX(0) } }`}</style>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 20px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Order Detail</div>
            {order && <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginTop: 2 }}>{order.platformOrderId}</div>}
          </div>
          <button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 20, lineHeight: 1, padding: '2px 6px' }}>×</button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
          {loading && <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', paddingTop: 40 }}>Loading…</div>}
          {error && <div style={{ color: 'var(--danger)', fontSize: 13, textAlign: 'center', paddingTop: 40 }}>Order not found</div>}
          {order && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Status + platform */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, padding: '3px 10px', borderRadius: 100, background: `${statusColor[order.status] || 'var(--accent)'}22`, color: statusColor[order.status] || 'var(--accent)', fontWeight: 600 }}>
                  {order.status}
                </span>
                <span style={{ fontSize: 12, padding: '3px 10px', borderRadius: 100, background: 'var(--surface2)', color: 'var(--text-secondary)', fontWeight: 500, textTransform: 'capitalize' }}>
                  {order.platform}
                </span>
              </div>

              {/* Key numbers */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {[
                  { label: 'Gross Revenue', value: order.grossAmount ? `₹${parseFloat(order.grossAmount).toLocaleString('en-IN')}` : '—' },
                  { label: 'Net Revenue', value: order.netRevenue ? `₹${parseFloat(order.netRevenue).toLocaleString('en-IN')}` : '—' },
                  { label: 'Order Date', value: order.orderDate ? new Date(order.orderDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—' },
                  { label: 'Ship to', value: [order.customerCity, order.customerState].filter(Boolean).join(', ') || '—' },
                ].map(({ label, value }) => (
                  <div key={label} style={{ background: 'var(--surface2)', borderRadius: 'var(--radius)', padding: '10px 12px' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600, marginBottom: 4 }}>{label}</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{value}</div>
                  </div>
                ))}
              </div>

              {/* Items */}
              {Array.isArray(order.items) && order.items.length > 0 && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600, marginBottom: 8 }}>Items</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {order.items.map((item, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--surface2)', borderRadius: 'var(--radius)', fontSize: 13 }}>
                        <div>
                          <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{item.name || item.sku || 'Item'}</div>
                          {item.sku && item.name && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{item.sku}</div>}
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>×{item.qty || 1}</div>
                          {item.unitPrice && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>₹{parseFloat(item.unitPrice).toLocaleString('en-IN')} each</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default function SalesScreen({ onNavigate }) {
  const [period, setPeriod]           = useState(30);
  const [showModal, setShowModal]     = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(null);

  const { data: productsData } = useFetch('/products');
  const { data, loading, error, refetch } = useFetch(`/analytics/order-sales?days=${period}`);
  // Sales the owner typed in by hand (Instagram, WhatsApp, walk-ins…) — these aren't marketplace orders.
  const { data: manualData } = useFetch('/sales-records?limit=100');
  const cutoff = Date.now() - period * 24 * 60 * 60 * 1000;
  const manualSales = (manualData?.records || []).filter(r => new Date(r.date).getTime() >= cutoff);

  const orders   = data?.orders   || [];
  const trend    = data?.trend    || [];
  const products = productsData   || [];

  const PLATFORM_COLOR = { meesho: '#F43397', ajio: '#E91E63' };

  return (
    <div className="page" style={{ animation: 'fadeIn 0.25s ease' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title">Sales</h1>
          <p className="page-subtitle">Delivered & shipped orders from all platforms</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {/* Period selector */}
          <div style={{ display: 'flex', background: 'var(--surface2)', borderRadius: 'var(--radius)', border: '1px solid var(--border)', overflow: 'hidden' }}>
            {PERIOD_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => setPeriod(opt.value)}
                style={{
                  padding: '5px 12px', fontSize: 12, fontWeight: 500, border: 'none', cursor: 'pointer',
                  background: period === opt.value ? 'var(--accent)' : 'transparent',
                  color: period === opt.value ? '#fff' : 'var(--text-secondary)',
                  transition: 'all 0.15s',
                }}
              >{opt.label}</button>
            ))}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={refetch} disabled={loading}>
            <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
          </button>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <Plus size={14} /> Manual Sale
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="skeleton" style={{ height: 100 }} />
          <div className="skeleton" style={{ height: 56 }} />
          <div className="skeleton" style={{ height: 56 }} />
          <div className="skeleton" style={{ height: 56 }} />
        </div>
      ) : error ? (
        <div style={{ padding: 20, color: 'var(--danger)', fontSize: 13 }}>
          Failed to load sales.{' '}
          <button onClick={refetch} style={{ textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)', fontSize: 13 }}>Retry</button>
        </div>
      ) : orders.length === 0 && manualSales.length > 0 ? null : orders.length === 0 ? (
        <div className="empty-state">
          <TrendingUp size={32} style={{ opacity: 0.3 }} />
          <h3>No sales yet</h3>
          <p>Import your Meesho or Ajio order report in Settings → Integrations to see sales here.</p>
          <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => onNavigate && onNavigate('settings')}>
            Go to Integrations
          </button>
        </div>
      ) : (
        <>
          {/* Summary cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
            {[
              { label: 'Revenue',    value: fmt(data.totalRevenue), color: 'var(--success)' },
              { label: 'Orders',     value: (data.totalOrders || 0).toLocaleString('en-IN'), color: 'var(--accent)' },
              { label: 'Units Sold', value: (data.totalUnits  || 0).toLocaleString('en-IN'), color: 'var(--text-secondary)' },
            ].map(m => (
              <div key={m.label} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '14px 18px', boxShadow: 'var(--shadow-sm)' }}>
                <div style={{ fontSize: 24, fontWeight: 700, color: m.color, fontVariantNumeric: 'tabular-nums' }}>{m.value}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{m.label}</div>
              </div>
            ))}
          </div>

          {/* Line graph */}
          <RevenueLineGraph trend={trend} />

          {/* Orders table */}
          <div className="card" style={{ padding: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
                  {['Order ID', 'Product / SKU', 'Qty', 'Revenue', 'Platform', 'Status', 'Date'].map(h => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 200).map((o, i) => {
                  const items = Array.isArray(o.items) ? o.items : [];
                  const firstItem = items[0];
                  const totalQty = items.reduce((s, it) => s + (it.qty || 1), 0);
                  const platformColor = PLATFORM_COLOR[o.platform] || 'var(--accent)';
                  const openable = Boolean(o.platformOrderId);
                  return (
                    <tr key={o.platformOrderId || i}
                      tabIndex={openable ? 0 : undefined}
                      role={openable ? 'button' : undefined}
                      aria-label={openable ? `View order ${o.platformOrderId}` : undefined}
                      style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.1s', cursor: openable ? 'pointer' : 'default' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      onFocus={e => e.currentTarget.style.background = 'var(--surface2)'}
                      onBlur={e => e.currentTarget.style.background = 'transparent'}
                      onClick={() => openable && setSelectedOrderId(o.platformOrderId)}
                      onKeyDown={e => {
                        if (!openable) return;
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedOrderId(o.platformOrderId); }
                      }}
                    >
                      <td style={{ padding: '10px 14px', fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                        {(o.platformOrderId || '').slice(0, 14)}
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 500 }}>
                        {firstItem?.name || firstItem?.sku || '—'}
                        {items.length > 1 && <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 4 }}>+{items.length - 1}</span>}
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: 13, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>{totalQty}</td>
                      <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 600, color: 'var(--success)', fontVariantNumeric: 'tabular-nums' }}>{fmt(o.grossAmount)}</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 100, background: `${platformColor}22`, color: platformColor, fontWeight: 600, textTransform: 'capitalize' }}>
                          {o.platform}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 100, background: o.status === 'delivered' ? 'var(--success-dim)' : 'var(--accent-dim)', color: o.status === 'delivered' ? 'var(--success)' : 'var(--accent)', fontWeight: 500 }}>
                          {o.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-muted)' }}>{fmtDate(o.orderDate)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {orders.length > 200 && (
              <div style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-muted)', borderTop: '1px solid var(--border)' }}>
                Showing first 200 of {orders.length} orders — narrow the date range to see more
              </div>
            )}
          </div>
        </>
      )}

      {!loading && !error && manualSales.length > 0 && (
        <div className="card" style={{ padding: 0, marginTop: orders.length > 0 ? 20 : 0 }}>
          <div style={{ padding: '12px 14px', fontSize: 13, fontWeight: 600, borderBottom: '1px solid var(--border)' }}>
            Manual sales <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>· {manualSales.length} in the last {period} days</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
                {['Product', 'Qty', 'Price', 'Channel', 'Date'].map(h => (
                  <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {manualSales.map(r => (
                <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 500 }}>{r.product?.name || r.product?.sku || '—'}</td>
                  <td style={{ padding: '10px 14px', fontSize: 13, color: 'var(--text-secondary)' }}>{r.quantity}</td>
                  <td style={{ padding: '10px 14px', fontSize: 13, color: 'var(--success)' }}>{r.price ? fmt(parseFloat(r.price) * r.quantity) : '—'}</td>
                  <td style={{ padding: '10px 14px', fontSize: 12, textTransform: 'capitalize', color: 'var(--text-secondary)' }}>{r.channel || 'direct'}</td>
                  <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-muted)' }}>{fmtDate(r.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <AddSaleModal
          products={products}
          onClose={() => setShowModal(false)}
          onSuccess={() => { setShowModal(false); refetch(); }}
        />
      )}

      {selectedOrderId && (
        <OrderDetailPanel
          platformOrderId={selectedOrderId}
          onClose={() => setSelectedOrderId(null)}
        />
      )}
    </div>
  );
}
