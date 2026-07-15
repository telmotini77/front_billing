import { useState, useEffect } from 'react';

interface Category {
  id: string;
  name: string;
}

interface Product {
  id: string;
  sku: string;
  name: string;
  price: number;
  stock: number;
  hasIva: boolean;
  categoryId?: string | null;
}

interface BillingInvoiceItem {
  id: string;
  productId: string;
  quantity: number;
}

interface BillingInvoice {
  id: string;
  claveAcceso: string;
  clientName: string;
  amount: number;
  subtotal: number;
  iva: number;
  status: string;
  sentToClient: boolean;
  createdAt: string;
  items: BillingInvoiceItem[];
}

interface UserProfile {
  id: string;
  email: string;
  name: string;
  ruc: string;
  sriSimulate: boolean;
  sriEnvironment: string;
  signatureBase64?: string;
  signaturePassword?: string;
  isBranch: boolean;
  parentCompanyRuc?: string | null;
  establishmentCode: string;
  emissionPoint: string;
  establishmentAddress: string;
}

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const BILLING_BASE = import.meta.env.VITE_BILLING_URL || 'http://localhost:3001';

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('billing_token'));
  const [user, setUser] = useState<UserProfile | null>(null);

  // Catalog and invoices data
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);

  // Cart & POS state
  const [cart, setCart] = useState<{ product: Product; quantity: number }[]>([]);
  const [clientName, setClientName] = useState('');
  const [clientRuc, setClientRuc] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [ivaDesglose, setIvaDesglose] = useState(true);

  // Search and filter
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Auth form
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Load profile and initial data if token exists
  useEffect(() => {
    if (token) {
      fetchProfile();
    }
  }, [token]);

  const fetchProfile = async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/profile`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const profile = await res.json();
        // If employee token, load owner's SRI config and products
        const ownerId = profile.ownerId ?? profile.id;
        const sriRes = await fetch(`${API_BASE}/auth/profile/sri-config-internal?userId=${ownerId}`);
        if (sriRes.ok) {
          const sriData = await sriRes.json();
          setUser({ ...profile, id: ownerId, ruc: profile.ownerRuc ?? profile.ruc, name: profile.ownerName ?? profile.name, ...sriData });
        } else {
          setUser({ ...profile, id: ownerId });
        }
        fetchCatalog(ownerId);
        fetchInvoices(ownerId);
      } else {
        handleLogout();
      }
    } catch (err) {
      console.error('Error fetching profile:', err);
      handleLogout();
    }
  };

  const fetchCatalog = async (ownerId?: string) => {
    const id = ownerId ?? user?.id;
    if (!id) return;
    try {
      const prodRes = await fetch(`${API_BASE}/products`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const catRes = await fetch(`${API_BASE}/categories`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (prodRes.ok) setProducts(await prodRes.json());
      if (catRes.ok) setCategories(await catRes.json());
    } catch (err) {
      console.error('Error loading catalog:', err);
    }
  };

  const fetchInvoices = async (userId: string) => {
    try {
      const res = await fetch(`${BILLING_BASE}/invoices`, {
        headers: { 'x-user-id': userId }
      });
      if (res.ok) {
        setInvoices(await res.json());
      }
    } catch (err) {
      console.error('Error loading invoices:', err);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      // Try employee login first, then fall back to owner login
      const res = await fetch(`${BILLING_BASE}/auth/login-employee`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput, password: passwordInput })
      });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem('billing_token', data.accessToken ?? data.access_token);
        setToken(data.accessToken ?? data.access_token);
      } else {
        const data = await res.json();
        setAuthError(data.message || 'Credenciales inválidas. Verifica tu correo y contraseña de empleado.');
      }
    } catch (err) {
      setAuthError('Error de conexión con el backend.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('billing_token');
    setToken(null);
    setUser(null);
    setProducts([]);
    setInvoices([]);
    setCart([]);
  };

  // Cart operations
  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      alert('Producto sin stock disponible.');
      return;
    }
    const existing = cart.find(item => item.product.id === product.id);
    if (existing) {
      if (existing.quantity >= product.stock) {
        alert('No puedes vender más del stock físico actual.');
        return;
      }
      setCart(cart.map(item => 
        item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
      ));
    } else {
      setCart([...cart, { product, quantity: 1 }]);
    }
  };

  const updateCartQty = (productId: string, qty: number) => {
    const item = cart.find(i => i.product.id === productId);
    if (!item) return;
    if (qty <= 0) {
      setCart(cart.filter(i => i.product.id !== productId));
      return;
    }
    if (qty > item.product.stock) {
      alert('Excede el stock disponible.');
      return;
    }
    setCart(cart.map(i => i.product.id === productId ? { ...i, quantity: qty } : i));
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter(item => item.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setClientRuc('');
    setClientName('');
    setClientEmail('');
  };

  // Calculations
  const calculateCartSubtotal = () => {
    return cart.reduce((sum, item) => sum + (item.product.price * item.quantity), 0);
  };

  const calculateCartIva = () => {
    if (!ivaDesglose) return 0;
    // Calculate 15% IVA for items with hasIva set to true
    return cart.reduce((sum, item) => {
      if (item.product.hasIva) {
        return sum + (item.product.price * item.quantity * 0.15);
      }
      return sum;
    }, 0);
  };

  const calculateCartTotal = () => {
    return calculateCartSubtotal() + calculateCartIva();
  };

  // Issue invoice
  const handleEmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (cart.length === 0) {
      alert('El carrito de compras está vacío.');
      return;
    }
    if (!clientName || !clientRuc) {
      alert('Debe rellenar los datos obligatorios del cliente.');
      return;
    }

    setActionLoading(true);
    try {
      const subtotal = calculateCartSubtotal();
      const iva = calculateCartIva();
      const totalAmount = subtotal + iva;

      const payload = {
        clientName,
        amount: Number(totalAmount.toFixed(2)),
        hasIva: ivaDesglose,
        ivaRate: 15,
        items: cart.map(i => ({
          productId: i.product.id,
          quantity: i.quantity
        })),
        user: {
          id: user.id,
          ruc: user.ruc,
          name: user.name,
          sriEnvironment: user.sriEnvironment,
          signatureBase64: user.signatureBase64,
          signaturePassword: user.signaturePassword,
          sriSimulate: user.sriSimulate,
          isBranch: user.isBranch,
          parentCompanyRuc: user.parentCompanyRuc,
          establishmentCode: user.establishmentCode,
          emissionPoint: user.emissionPoint,
          establishmentAddress: user.establishmentAddress
        }
      };

      const res = await fetch(`${BILLING_BASE}/invoices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        alert('Factura emitida y firmada digitalmente con éxito.');
        setCart([]);
        setClientName('');
        setClientRuc('');
        setClientEmail('');
        fetchInvoices(user.id);
        fetchCatalog();
      } else {
        const errData = await res.json();
        alert(errData.message || 'Error al emitir factura en el microservicio.');
      }
    } catch (err) {
      alert('Error de conexión con el microservicio de facturación.');
    } finally {
      setActionLoading(false);
    }
  };

  // Download XML
  const downloadXml = async (invoiceId: string) => {
    if (!user) return;
    try {
      const res = await fetch(`${BILLING_BASE}/invoices/${invoiceId}/xml?userId=${user.id}`);
      if (res.ok) {
        const data = await res.json();
        const element = document.createElement("a");
        const file = new Blob([data.xml], { type: 'text/xml' });
        element.href = URL.createObjectURL(file);
        element.download = `comprobante-${invoiceId}.xml`;
        document.body.appendChild(element);
        element.click();
        document.body.removeChild(element);
      } else {
        alert('Error al descargar XML');
      }
    } catch (err) {
      console.error(err);
      alert('Error al conectar con el microservicio.');
    }
  };

  // Filter products catalog
  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || p.sku.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'all' || p.categoryId === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  // Login layout
  if (!token || !user) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '1rem' }}>
        <div className="glass-panel animate-slideup" style={{ width: '100%', maxWidth: '420px', padding: '2.5rem 2rem', position: 'relative' }}>
          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 'bold', color: 'var(--text-primary)' }}>Portal de Facturación</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '6px' }}>
              Microservicio de Emisión y Control SRI
            </p>
          </div>

          <form onSubmit={handleLoginSubmit}>
            <div className="form-group">
              <label>Correo Electrónico:</label>
              <input 
                type="email" 
                required 
                placeholder="correo@empresa.com" 
                value={emailInput} 
                onChange={(e) => setEmailInput(e.target.value)} 
              />
            </div>
            <div className="form-group">
              <label>Contraseña:</label>
              <input 
                type="password" 
                required 
                placeholder="••••••••" 
                value={passwordInput} 
                onChange={(e) => setPasswordInput(e.target.value)} 
              />
            </div>

            {authError && (
              <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '10px', borderRadius: '6px', color: '#f87171', fontSize: '12.5px', marginBottom: '15px' }}>
                {authError}
              </div>
            )}

            <button type="submit" className="btn btn-cyan w-full" style={{ width: '100%', marginTop: '10px' }} disabled={authLoading}>
              {authLoading ? 'Verificando...' : 'Iniciar Sesión'}
            </button>
          </form>

          <footer style={{ marginTop: '2rem', textAlign: 'center', fontSize: '11px', color: 'var(--text-muted)' }}>
            AuraContable Facturación Microservice Frontend &copy; 2026
          </footer>
        </div>
      </div>
    );
  }

  // POS Dashboard layout
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%' }}>
      
      {/* Top Header */}
      <header className="billing-header" style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '1rem 2rem',
        background: 'var(--panel)',
        borderBottom: '1px solid var(--border)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
        position: 'sticky',
        top: 0,
        zIndex: 100
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img src="/faura.svg" alt="Aura Logo" style={{ width: '32px', height: '32px', objectFit: 'contain' }} />
          <div>
            <strong style={{ fontSize: '16px', color: 'var(--text-primary)', display: 'block' }}>AURA BILLING CONSOLE</strong>
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Establecimiento: <strong>{user.establishmentCode}</strong> | Punto Emisión: <strong>{user.emissionPoint}</strong> | SRI: {user.sriSimulate ? <span style={{ color: 'var(--accent)' }}>Simulado</span> : <span style={{ color: 'var(--success)' }}>Real</span>}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div style={{ textAlign: 'right', fontSize: '12px' }}>
            <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Empresa: <strong>{user.name}</strong></span>
            <span style={{ color: 'var(--text-muted)' }}>RUC: {user.ruc}</span>
          </div>
          <button className="btn" onClick={handleLogout} style={{ padding: '6px 12px', fontSize: '12px' }}>
            Cerrar Sesión
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="billing-main" style={{
        display: 'grid',
        gridTemplateColumns: '1.2fr 0.8fr',
        gap: '2rem',
        padding: '2rem',
        flexGrow: 1,
        maxWidth: '1600px',
        width: '100%',
        margin: '0 auto'
      }}>
        
        {/* Left Side: Catalog & Invoices */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* Catalog Section */}
          <section className="glass-panel" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <h3 style={{ color: 'var(--text-primary)', fontSize: '16px', fontWeight: 'bold' }}>🛒 Catálogo de Venta</h3>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                
                {/* Search */}
                <input 
                  type="text" 
                  placeholder="Buscar SKU o nombre..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    background: '#ffffff',
                    border: '1px solid var(--border)',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    color: 'var(--text-primary)',
                    fontSize: '13px',
                    outline: 'none'
                  }}
                />

                {/* Category filter */}
                <select 
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  style={{
                    background: '#ffffff',
                    border: '1px solid var(--border)',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    color: 'var(--text-primary)',
                    fontSize: '13px',
                    outline: 'none'
                  }}
                >
                  <option value="all">Todas las Categorías</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.id} style={{ color: '#000' }}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Catalog Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem', maxHeight: '350px', overflowY: 'auto', paddingRight: '4px' }}>
              {filteredProducts.length > 0 ? (
                filteredProducts.map(p => (
                  <div key={p.id} style={{
                    background: '#ffffff',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '10px',
                    transition: 'border-color 0.2s',
                  }}
                  className="product-card"
                  >
                    <div>
                      <span style={{ fontSize: '10px', color: 'var(--accent)', fontFamily: 'monospace', display: 'block' }}>SKU: {p.sku}</span>
                      <strong style={{ display: 'block', fontSize: '13px', color: 'var(--text-primary)', marginTop: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={p.name}>
                        {p.name}
                      </strong>
                      <span style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                        Stock Físico: <strong style={{ color: p.stock > 0 ? 'var(--success)' : 'var(--error)' }}>{p.stock}</strong>
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '14px', fontWeight: 'bold', color: 'var(--accent-secondary)' }}>
                        ${p.price.toFixed(2)}
                      </span>
                      <button 
                        className="btn btn-cyan" 
                        onClick={() => addToCart(p)}
                        style={{ padding: '4px 8px', fontSize: '11px', borderRadius: '4px' }}
                        disabled={p.stock <= 0}
                      >
                        + Agregar
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                  No se encontraron productos en el catálogo.
                </div>
              )}
            </div>
          </section>

          {/* Invoices History list panel */}
          <div className="glass-panel animate-slideup" style={{ padding: '1.5rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem', minHeight: '300px' }}>
            <h3 style={{ color: 'var(--text-primary)', fontSize: '16px', fontWeight: 'bold' }}>📋 Facturas Recientes</h3>

            <div style={{ flex: 1, overflow: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '8px' }}>Fecha</th>
                    <th style={{ padding: '8px' }}>Cliente</th>
                    <th style={{ padding: '8px' }}>Valor</th>
                    <th style={{ padding: '8px' }}>Estado SRI</th>
                    <th style={{ padding: '8px', textAlign: 'right' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length > 0 ? (
                    invoices.map(inv => (
                      <tr key={inv.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '8px', whiteSpace: 'nowrap' }}>{new Date(inv.createdAt).toLocaleString()}</td>
                        <td style={{ padding: '8px' }}><strong>{inv.clientName}</strong></td>
                        <td style={{ padding: '8px', fontWeight: 'bold', color: 'var(--accent-secondary)' }}>${inv.amount.toFixed(2)}</td>
                        <td style={{ padding: '8px' }}>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '12px',
                            fontSize: '10px',
                            fontWeight: 'bold',
                            background: inv.status === 'AUTORIZADO' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                            color: inv.status === 'AUTORIZADO' ? 'var(--success)' : '#fbbf24',
                            border: `1px solid ${inv.status === 'AUTORIZADO' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`
                          }}>
                            {inv.status}
                          </span>
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right', display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                          <button 
                            className="btn" 
                            onClick={() => downloadXml(inv.id)}
                            style={{ padding: '3px 8px', fontSize: '11px', borderRadius: '4px' }}
                            title="Descargar XML firmado oficial"
                          >
                            💾 XML
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                        No se han emitido facturas recientemente.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* Right Column: POS Cart, Totals & Billing parameters */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          <div className="glass-panel animate-slideup" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: 'var(--text-primary)', fontSize: '16px', fontWeight: 'bold', margin: 0 }}>🧾 Checkout & Detalle de Venta</h3>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  style={{
                    background: 'transparent',
                    border: '1px solid var(--error)',
                    color: 'var(--error)',
                    borderRadius: '6px',
                    padding: '4px 8px',
                    fontSize: '11px',
                    cursor: 'pointer',
                    fontWeight: '600',
                    transition: 'all 0.2s'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'var(--error)';
                    e.currentTarget.style.color = '#ffffff';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = 'var(--error)';
                  }}
                >
                  ✕ Vaciar
                </button>
              )}
            </div>

            {/* Cart items list */}
            <div style={{ background: 'rgba(0,0,0,0.03)', border: '1px solid var(--border)', borderRadius: '8px', padding: '10px', maxHeight: '200px', overflowY: 'auto' }}>
              {cart.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {cart.map(item => (
                    <div key={item.product.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px' }}>
                      <div style={{ flex: 1, minWidth: 0, paddingRight: '8px' }}>
                        <span style={{ display: 'block', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.product.name}</span>
                        <span style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>P. Unit: ${item.product.price.toFixed(2)}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input 
                          type="number" 
                          value={item.quantity}
                          min="0"
                          max={item.product.stock}
                          onChange={(e) => updateCartQty(item.product.id, Number(e.target.value))}
                          style={{
                            width: '50px',
                            background: '#ffffff',
                            border: '1px solid var(--border)',
                            color: 'var(--text-primary)',
                            textAlign: 'center',
                            borderRadius: '4px',
                            padding: '2px 4px',
                            outline: 'none',
                            fontSize: '12px'
                          }}
                        />
                        <strong style={{ color: 'var(--text-primary)', width: '60px', textAlign: 'right' }}>
                          ${(item.product.price * item.quantity).toFixed(2)}
                        </strong>
                        <button 
                          type="button"
                          onClick={() => removeFromCart(item.product.id)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--error)',
                            cursor: 'pointer',
                            fontSize: '14px',
                            padding: '2px 4px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '4px',
                            transition: 'background 0.2s'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(176, 0, 32, 0.1)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                          title="Eliminar ítem del pedido"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1.5rem', fontSize: '13px' }}>
                  El carrito está vacío. Agregue productos.
                </div>
              )}
            </div>

            {/* Customer form */}
            <form onSubmit={handleEmitInvoice} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="form-group">
                <label>RUC o Cédula Cliente (Obligatorio):</label>
                <input 
                  type="text" 
                  required 
                  placeholder="Ej. 1792134568001 o 9999999999999" 
                  value={clientRuc}
                  onChange={(e) => setClientRuc(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Nombre del Cliente (Obligatorio):</label>
                <input 
                  type="text" 
                  required 
                  placeholder="Ej. Consumidor Final o Juan Pérez" 
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Correo Electrónico:</label>
                <input 
                  type="email" 
                  placeholder="ejemplo@correo.com" 
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                />
              </div>

              {/* Tax configuration checkbox */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', margin: '5px 0' }}>
                <input 
                  type="checkbox" 
                  id="ivaDesglose" 
                  checked={ivaDesglose} 
                  onChange={(e) => setIvaDesglose(e.target.checked)} 
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <label htmlFor="ivaDesglose" style={{ color: 'var(--text-primary)', cursor: 'pointer' }}>
                  Desglosar 15% de IVA (solo productos gravados)
                </label>
              </div>

              {/* Summary calculations */}
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '10px', marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13.5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>Subtotal:</span>
                  <span>${calculateCartSubtotal().toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>IVA Desglosado:</span>
                  <span>${calculateCartIva().toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-primary)', fontSize: '16px', fontWeight: 'bold', borderTop: '1px dashed var(--border)', paddingTop: '6px', marginTop: '4px' }}>
                  <span>Total Factura:</span>
                  <span style={{ color: 'var(--accent)' }}>${calculateCartTotal().toFixed(2)}</span>
                </div>
              </div>

              <button 
                type="submit" 
                className="btn btn-cyan" 
                style={{ width: '100%', padding: '12px', fontSize: '14px', marginTop: '12px', display: 'flex', justifyContent: 'center', gap: '10px' }}
                disabled={actionLoading || cart.length === 0}
              >
                {actionLoading ? 'Procesando Transmisión...' : '🚀 Firmar y Transmitir al SRI'}
              </button>
            </form>
          </div>

        </div>

      </main>

    </div>
  );
}
