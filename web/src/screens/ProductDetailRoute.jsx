import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ProductDetail from './ProductDetail';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../api/client';
import { isDeadStock as deadStockCheck, idleDays } from '../utils/deadStock';

function mapProduct(p) {
  const lots = p.stockLots || [];
  const totalQty = lots.reduce((sum, l) => sum + (l.quantity || 0), 0);
  const hasConflict = lots.some(l => l.confidenceState === 'conflict_detected');
  const hasVerified = lots.some(l => ['count_verified', 'sales_reconciled'].includes(l.confidenceState));
  const status = hasConflict ? 'unverified' : hasVerified ? 'verified' : 'draft';
  return {
    ...p,
    name: p.name || 'Unnamed product',
    category: p.category || 'Uncategorized',
    status,
    missingDetails: [
      ...(!p.name ? ['name'] : []),
      ...(!p.sellingPrice ? ['price'] : []),
      ...(!lots.some(l => l.quantity != null) && lots.length > 0 ? ['quantity'] : []),
    ],
    quantity: totalQty || null,
    price: p.sellingPrice ? parseFloat(p.sellingPrice) : null,
    isDeadStock: deadStockCheck(p, totalQty),
    daysUnmoved: idleDays(p),
  };
}

export default function ProductDetailRoute() {
  const { productId } = useParams();
  const { token } = useAuth();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const p = await api.get(`/products/${productId}`, token);
      setProduct(mapProduct(p));
    } catch (err) {
      setError(err.message || 'Failed to load product');
    } finally {
      setLoading(false);
    }
  }, [productId, token]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading…</div>;
  }

  if (error || !product) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <p style={{ color: 'var(--danger)', marginBottom: 12 }}>{error || "Couldn't load product."}</p>
        <button className="btn btn-ghost" onClick={() => navigate('/inventory')}>Back to inventory</button>
      </div>
    );
  }

  return (
    <ProductDetail
      product={product}
      onBack={() => navigate('/inventory')}
      onUpdate={load}
    />
  );
}
