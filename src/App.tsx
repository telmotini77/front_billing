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
        clientRuc,
        clientEmail,
        amount: Number(totalAmount.toFixed(2)),
        hasIva: ivaDesglose,
        ivaRate: 15,
        items: cart.map(i => ({
          productId: i.product.id,
          sku: i.product.sku,
          name: i.product.name,
          price: i.product.price,
          hasIva: i.product.hasIva,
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

  // Helper for cart row SKU input
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const [skuSearch, setSkuSearch] = useState('');

  const handleAddRow = () => {
    // We add an empty item, but cart is typed as {product: Product, quantity: number}.
    // For the UI to work, we might need a placeholder or just rely on a separate 'cartRows' state.
    // Let's keep it simple: cart remains only valid products. 
    // We will render the cart, plus one empty row at the bottom for new entries.
  };

  const handleSkuSearch = (sku: string, index: number) => {
    setSkuSearch(sku);
    setActiveRow(index);
    setSearchQuery(sku); // Reuse existing search logic
  };

  const handleSelectProduct = (product: Product, index: number) => {
    // If it's a new row (index === cart.length)
    if (index === cart.length) {
      addToCart(product);
    } else {
      // Replace product in existing row? Normally you just update qty.
      // We will just add it if they type in the empty row.
    }
    setActiveRow(null);
    setSkuSearch('');
    setSearchQuery('');
  };

  // POS Dashboard layout
  return (
    <div className="billing-app-container">
      <div className="billing-app fade-in">
        
        {/* Toolbar */}
        <div className="toolbar">
          <button className="btn warning">🔍 Buscar</button>
          <button className="btn primary" onClick={handleEmitInvoice} disabled={actionLoading}>
            {actionLoading ? 'Procesando...' : '💾 Guardar / Emitir'}
          </button>
          <button className="btn" onClick={clearCart}>➕ Nuevo</button>
          <button className="btn">✏️ Modificar</button>
          <button className="btn danger" onClick={clearCart}>❌ Cancelar</button>
          <button className="btn">🖨️ Imprimir</button>
          <button className="btn" onClick={handleLogout} style={{ marginLeft: 'auto' }}>Cerrar Sesión</button>
        </div>

        {/* Tabs */}
        <div className="tabs">
          <div className="tab active">Facturación</div>
          <div className="tab">Mantenimiento</div>
        </div>

        <div className="content">
          {user.sriSimulate && (
            <div className="mode-banner">MODO DE AUTORIZACIÓN : PRUEBAS</div>
          )}

          <div className="top-section">
            {/* Form Panel */}
            <div className="form-panel">
              <div className="form-group">
                <label>Emisión</label>
                <input type="date" defaultValue={new Date().toISOString().split('T')[0]} readOnly />
              </div>
              <div className="form-group">
                <label>Facturador</label>
                <select><option>{user.name}</option></select>
              </div>
              <div className="form-group checkbox-group" style={{ gridRow: 'span 2' }}>
                <label className="checkbox-label">
                  <input type="checkbox" checked={ivaDesglose} onChange={(e) => setIvaDesglose(e.target.checked)} /> 
                  Desglosar IVA 15%
                </label>
                <label className="checkbox-label">
                  <input type="checkbox" defaultChecked /> Contabilizado
                </label>
              </div>
              
              <div className="form-group">
                <label>RUC / Cédula Cliente</label>
                <input 
                  type="text" 
                  required 
                  placeholder="Ej. 1792134568001" 
                  value={clientRuc}
                  onChange={(e) => setClientRuc(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Nombre Cliente</label>
                <input 
                  type="text" 
                  required 
                  placeholder="Consumidor Final" 
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                />
              </div>

              <div className="form-group col-span-2">
                <label>Correo Electrónico</label>
                <input 
                  type="email" 
                  placeholder="ejemplo@correo.com" 
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                />
              </div>

              <div className="form-row-multi">
                <div className="form-group">
                  <label>Establecimiento</label>
                  <input type="text" value={user.establishmentCode} readOnly />
                </div>
                <div className="form-group">
                  <label>Punto Emisión</label>
                  <input type="text" value={user.emissionPoint} readOnly />
                </div>
              </div>
            </div>

            {/* Totals Panel */}
            <div className="totals-panel">
              <div className="total-display">
                <span>Total a Pagar</span>
                <div className="amount">${calculateCartTotal().toFixed(2)}</div>
              </div>
              
              <div className="totals-grid">
                <div>
                  <div className="totals-row"><span>Sub Total No Obj.</span> <span>0.00</span></div>
                  <div className="totals-row"><span>Sub Total Exento</span> <span>0.00</span></div>
                  <div className="totals-row"><span>Total ICE</span> <span>0.00</span></div>
                  <div className="totals-row"><span>Total IVA 15%</span> <span>${calculateCartIva().toFixed(2)}</span></div>
                  <div className="totals-row"><span>Propina</span> <span>0.00</span></div>
                </div>
                <div>
                  <div className="totals-row"><span>Sub Total</span> <span>${calculateCartSubtotal().toFixed(2)}</span></div>
                  <div className="totals-row"><span>Descuento %</span> <span>0.00</span></div>
                  <div className="totals-row"><span>Descuento $</span> <span>0.00</span></div>
                  <div className="totals-row highlight"><span>Total General</span> <span>${calculateCartTotal().toFixed(2)}</span></div>
                </div>
              </div>
            </div>
          </div>

          {/* Actions Bar */}
          <div className="actions-bar">
            <button className="btn orange">ℹ️ Información</button>
            <button className="btn orange">📦 Existencias</button>
            <button className="btn teal">📑 Series</button>
            <button className="btn teal">🏷️ Lotes</button>
          </div>

          {/* Data Grid */}
          <div className="grid-container">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '150px' }}>Código SKU</th>
                  <th>Descripción del Producto</th>
                  <th style={{ width: '100px' }}>Cantidad</th>
                  <th style={{ width: '120px' }}>P. Unitario</th>
                  <th style={{ width: '100px' }}>Desc. %</th>
                  <th style={{ width: '100px' }}>IVA</th>
                  <th style={{ width: '120px', textAlign: 'right' }}>Total</th>
                  <th style={{ width: '50px' }}></th>
                </tr>
              </thead>
              <tbody>
                {/* Existing Cart Items */}
                {cart.map((item, idx) => (
                  <tr key={item.product.id}>
                    <td>
                      <input type="text" className="td-input" value={item.product.sku} readOnly />
                    </td>
                    <td>
                      <input type="text" className="td-input" value={item.product.name} readOnly />
                    </td>
                    <td>
                      <input 
                        type="number" 
                        className="td-input number" 
                        value={item.quantity} 
                        min="1"
                        max={item.product.stock}
                        onChange={(e) => updateCartQty(item.product.id, Number(e.target.value))}
                      />
                    </td>
                    <td>
                      <input type="text" className="td-input number" value={item.product.price.toFixed(2)} readOnly />
                    </td>
                    <td>
                      <input type="text" className="td-input number" defaultValue="0.00" readOnly />
                    </td>
                    <td>
                      <input type="text" className="td-input number" value={ivaDesglose && item.product.hasIva ? '15%' : '0%'} readOnly />
                    </td>
                    <td>
                      <input type="text" className="td-input number" value={(item.product.price * item.quantity).toFixed(2)} readOnly />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button 
                        type="button"
                        onClick={() => removeFromCart(item.product.id)}
                        style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: '16px' }}
                      >
                        🗑️
                      </button>
                    </td>
                  </tr>
                ))}
                
                {/* Empty Row for adding new items via Search */}
                <tr style={{ position: 'relative' }}>
                  <td>
                    <input 
                      type="text" 
                      className="td-input" 
                      placeholder="Buscar SKU..." 
                      value={activeRow === cart.length ? skuSearch : ''}
                      onChange={(e) => handleSkuSearch(e.target.value, cart.length)}
                      onFocus={() => handleSkuSearch('', cart.length)}
                    />
                    {activeRow === cart.length && filteredProducts.length > 0 && (
                      <div className="suggestions-dropdown">
                        {filteredProducts.slice(0, 5).map(p => (
                          <div 
                            key={p.id} 
                            className="suggestion-item"
                            onClick={() => handleSelectProduct(p, cart.length)}
                          >
                            <strong>{p.sku}</strong> - {p.name} <span style={{color: 'var(--success)'}}>(${p.price.toFixed(2)})</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td><input type="text" className="td-input" placeholder="Seleccione un producto..." readOnly /></td>
                  <td><input type="number" className="td-input number" placeholder="0" readOnly /></td>
                  <td><input type="text" className="td-input number" placeholder="0.00" readOnly /></td>
                  <td><input type="text" className="td-input number" placeholder="0.00" readOnly /></td>
                  <td><input type="text" className="td-input number" placeholder="0.00" readOnly /></td>
                  <td><input type="text" className="td-input number" placeholder="0.00" readOnly /></td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="footer">
          <span><strong>Auditoría:</strong> Sistema</span>
          <span><strong>Creación:</strong> {new Date().toLocaleDateString()}</span>
          <span><strong>RUC Emisor:</strong> {user.ruc}</span>
        </div>

      </div>
    </div>
  );
}
