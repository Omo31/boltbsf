import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import type { Service, MeasurementUnit, DeliveryZone, PromoCode, AppSettings } from '../../types/order'

type SubPanel = 'services' | 'measurements' | 'zones' | 'promo' | 'config'

export function SettingsPanel() {
  const [activeSub, setActiveSub] = useState<SubPanel>('services')

  const subTabs: { key: SubPanel; label: string }[] = [
    { key: 'services', label: 'Services' },
    { key: 'measurements', label: 'Measurements' },
    { key: 'zones', label: 'Delivery Zones' },
    { key: 'promo', label: 'Promo Codes' },
    { key: 'config', label: 'Tax & Expiry' },
  ]

  return (
    <div className="settings-panel">
      <div className="settings-subtabs">
        {subTabs.map((t) => (
          <button
            key={t.key}
            className={`settings-subtab ${activeSub === t.key ? 'settings-subtab--active' : ''}`}
            onClick={() => setActiveSub(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="settings-content">
        {activeSub === 'services' && <ServicesManager />}
        {activeSub === 'measurements' && <MeasurementsManager />}
        {activeSub === 'zones' && <DeliveryZonesManager />}
        {activeSub === 'promo' && <PromoCodesManager />}
        {activeSub === 'config' && <AppConfigManager />}
      </div>
    </div>
  )
}

function ServicesManager() {
  const [items, setItems] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Service | null>(null)
  const [showForm, setShowForm] = useState(false)

  const fetch = useCallback(async () => {
    setLoading(true)
    const { data, error: e } = await supabase.from('services').select('*').order('sort_order')
    if (e) { setError(e.message); setLoading(false); return }
    setItems((data ?? []) as Service[])
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const handleSave = async (data: Partial<Service>) => {
    if (editing) {
      const { error: e } = await supabase.from('services').update(data).eq('id', editing.id)
      if (e) { setError(e.message); return }
    } else {
      const { error: e } = await supabase.from('services').insert(data)
      if (e) { setError(e.message); return }
    }
    setShowForm(false); setEditing(null); setError(null); fetch()
  }

  const handleDelete = async (id: string) => {
    const { error: e } = await supabase.from('services').delete().eq('id', id)
    if (e) { setError(e.message); return }
    fetch()
  }

  return (
    <div className="settings-section">
      <div className="settings-section__header">
        <h3 className="settings-section__title">Services Offered</h3>
        <button className="btn btn--primary" onClick={() => { setEditing(null); setShowForm(true) }}>+ Add Service</button>
      </div>
      {error && <p className="settings-error">{error}</p>}
      {loading ? <p className="settings-loading">Loading...</p> : (
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead><tr><th>Name</th><th>Description</th><th>Base Price</th><th>Active</th><th>Order</th><th>Actions</th></tr></thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id}>
                  <td className="settings-table__name">{s.name}</td>
                  <td className="settings-table__desc">{s.description ?? '—'}</td>
                  <td>₦{s.base_price.toLocaleString()}</td>
                  <td>{s.is_active ? 'Yes' : 'No'}</td>
                  <td>{s.sort_order}</td>
                  <td className="settings-table__actions">
                    <button className="btn btn--sm" onClick={() => { setEditing(s); setShowForm(true) }}>Edit</button>
                    <button className="btn btn--sm btn--danger" onClick={() => handleDelete(s.id)}>Delete</button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={6} className="settings-table__empty">No services yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {showForm && (
        <ServiceForm
          initial={editing}
          onSave={handleSave}
          onCancel={() => { setShowForm(false); setEditing(null) }}
        />
      )}
    </div>
  )
}

function ServiceForm({ initial, onSave, onCancel }: { initial: Service | null; onSave: (d: Partial<Service>) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [basePrice, setBasePrice] = useState(initial?.base_price?.toString() ?? '0')
  const [isActive, setIsActive] = useState(initial?.is_active ?? true)
  const [sortOrder, setSortOrder] = useState(initial?.sort_order?.toString() ?? '0')

  return (
    <div className="settings-modal-overlay" onClick={onCancel}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <h4 className="settings-modal__title">{initial ? 'Edit Service' : 'Add Service'}</h4>
        <div className="settings-form">
          <label className="settings-form__label">Name<input className="settings-form__input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Gift Wrapping" /></label>
          <label className="settings-form__label">Description<input className="settings-form__input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" /></label>
          <label className="settings-form__label">Base Price (₦)<input className="settings-form__input" type="number" value={basePrice} onChange={(e) => setBasePrice(e.target.value)} /></label>
          <label className="settings-form__label">Sort Order<input className="settings-form__input" type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} /></label>
          <label className="settings-form__check"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active</label>
        </div>
        <div className="settings-modal__actions">
          <button className="btn" onClick={onCancel}>Cancel</button>
          <button className="btn btn--primary" onClick={() => onSave({ name, description: description || null, base_price: parseFloat(basePrice) || 0, is_active: isActive, sort_order: parseInt(sortOrder) || 0 })} disabled={!name.trim()}>Save</button>
        </div>
      </div>
    </div>
  )
}

function MeasurementsManager() {
  const [items, setItems] = useState<MeasurementUnit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [newName, setNewName] = useState('')

  const fetch = useCallback(async () => {
    setLoading(true)
    const { data, error: e } = await supabase.from('measurement_units').select('*').order('sort_order')
    if (e) { setError(e.message); setLoading(false); return }
    setItems((data ?? []) as MeasurementUnit[])
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const handleAdd = async () => {
    if (!newName.trim()) return
    const maxOrder = items.reduce((mx, i) => Math.max(mx, i.sort_order), 0)
    const { error: e } = await supabase.from('measurement_units').insert({ unit_name: newName.trim(), sort_order: maxOrder + 1 })
    if (e) { setError(e.message); return }
    setNewName(''); setError(null); fetch()
  }

  const handleToggle = async (item: MeasurementUnit) => {
    const { error: e } = await supabase.from('measurement_units').update({ is_active: !item.is_active }).eq('id', item.id)
    if (e) { setError(e.message); return }
    fetch()
  }

  const handleDelete = async (id: string) => {
    const { error: e } = await supabase.from('measurement_units').delete().eq('id', id)
    if (e) { setError(e.message); return }
    fetch()
  }

  return (
    <div className="settings-section">
      <div className="settings-section__header">
        <h3 className="settings-section__title">Measurement Units</h3>
      </div>
      {error && <p className="settings-error">{error}</p>}
      <div className="settings-inline-add">
        <input className="settings-form__input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. crates" onKeyDown={(e) => e.key === 'Enter' && handleAdd()} />
        <button className="btn btn--primary" onClick={handleAdd} disabled={!newName.trim()}>Add</button>
      </div>
      {loading ? <p className="settings-loading">Loading...</p> : (
        <div className="settings-chips">
          {items.map((u) => (
            <span key={u.id} className={`settings-chip ${u.is_active ? '' : 'settings-chip--inactive'}`}>
              {u.unit_name}
              <button className="settings-chip__btn" onClick={() => handleToggle(u)} title={u.is_active ? 'Deactivate' : 'Activate'}>{u.is_active ? '●' : '○'}</button>
              <button className="settings-chip__btn settings-chip__btn--danger" onClick={() => handleDelete(u.id)} title="Delete">✕</button>
            </span>
          ))}
          {items.length === 0 && <p className="settings-loading">No units yet.</p>}
        </div>
      )}
    </div>
  )
}

function DeliveryZonesManager() {
  const [items, setItems] = useState<DeliveryZone[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<DeliveryZone | null>(null)
  const [showForm, setShowForm] = useState(false)

  const fetch = useCallback(async () => {
    setLoading(true)
    const { data, error: e } = await supabase.from('delivery_zones').select('*').order('sort_order')
    if (e) { setError(e.message); setLoading(false); return }
    setItems((data ?? []) as DeliveryZone[])
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const handleSave = async (data: Partial<DeliveryZone>) => {
    if (editing) {
      const { error: e } = await supabase.from('delivery_zones').update(data).eq('id', editing.id)
      if (e) { setError(e.message); return }
    } else {
      const { error: e } = await supabase.from('delivery_zones').insert(data)
      if (e) { setError(e.message); return }
    }
    setShowForm(false); setEditing(null); setError(null); fetch()
  }

  const handleDelete = async (id: string) => {
    const { error: e } = await supabase.from('delivery_zones').delete().eq('id', id)
    if (e) { setError(e.message); return }
    fetch()
  }

  return (
    <div className="settings-section">
      <div className="settings-section__header">
        <h3 className="settings-section__title">Delivery Zones</h3>
        <button className="btn btn--primary" onClick={() => { setEditing(null); setShowForm(true) }}>+ Add Zone</button>
      </div>
      {error && <p className="settings-error">{error}</p>}
      {loading ? <p className="settings-loading">Loading...</p> : (
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead><tr><th>Zone Name</th><th>Delivery Fee</th><th>Active</th><th>Order</th><th>Actions</th></tr></thead>
            <tbody>
              {items.map((z) => (
                <tr key={z.id}>
                  <td className="settings-table__name">{z.zone_name}</td>
                  <td>₦{z.delivery_fee.toLocaleString()}</td>
                  <td>{z.is_active ? 'Yes' : 'No'}</td>
                  <td>{z.sort_order}</td>
                  <td className="settings-table__actions">
                    <button className="btn btn--sm" onClick={() => { setEditing(z); setShowForm(true) }}>Edit</button>
                    <button className="btn btn--sm btn--danger" onClick={() => handleDelete(z.id)}>Delete</button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={5} className="settings-table__empty">No zones yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {showForm && (
        <ZoneForm initial={editing} onSave={handleSave} onCancel={() => { setShowForm(false); setEditing(null) }} />
      )}
    </div>
  )
}

function ZoneForm({ initial, onSave, onCancel }: { initial: DeliveryZone | null; onSave: (d: Partial<DeliveryZone>) => void; onCancel: () => void }) {
  const [zoneName, setZoneName] = useState(initial?.zone_name ?? '')
  const [deliveryFee, setDeliveryFee] = useState(initial?.delivery_fee?.toString() ?? '0')
  const [isActive, setIsActive] = useState(initial?.is_active ?? true)
  const [sortOrder, setSortOrder] = useState(initial?.sort_order?.toString() ?? '0')

  return (
    <div className="settings-modal-overlay" onClick={onCancel}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <h4 className="settings-modal__title">{initial ? 'Edit Zone' : 'Add Delivery Zone'}</h4>
        <div className="settings-form">
          <label className="settings-form__label">Zone Name<input className="settings-form__input" value={zoneName} onChange={(e) => setZoneName(e.target.value)} placeholder="Lekki Phase 1" /></label>
          <label className="settings-form__label">Delivery Fee (₦)<input className="settings-form__input" type="number" value={deliveryFee} onChange={(e) => setDeliveryFee(e.target.value)} /></label>
          <label className="settings-form__label">Sort Order<input className="settings-form__input" type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} /></label>
          <label className="settings-form__check"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active</label>
        </div>
        <div className="settings-modal__actions">
          <button className="btn" onClick={onCancel}>Cancel</button>
          <button className="btn btn--primary" onClick={() => onSave({ zone_name: zoneName, delivery_fee: parseFloat(deliveryFee) || 0, is_active: isActive, sort_order: parseInt(sortOrder) || 0 })} disabled={!zoneName.trim()}>Save</button>
        </div>
      </div>
    </div>
  )
}

function PromoCodesManager() {
  const [items, setItems] = useState<PromoCode[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  const fetch = useCallback(async () => {
    setLoading(true)
    const { data, error: e } = await supabase.from('promo_codes').select('*').order('created_at', { ascending: false })
    if (e) { setError(e.message); setLoading(false); return }
    setItems((data ?? []) as PromoCode[])
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const handleSave = async (data: Partial<PromoCode>) => {
    const { error: e } = await supabase.from('promo_codes').insert(data)
    if (e) { setError(e.message); return }
    setShowForm(false); setError(null); fetch()
  }

  const handleToggle = async (item: PromoCode) => {
    const { error: e } = await supabase.from('promo_codes').update({ is_active: !item.is_active }).eq('id', item.id)
    if (e) { setError(e.message); return }
    fetch()
  }

  const handleDelete = async (id: string) => {
    const { error: e } = await supabase.from('promo_codes').delete().eq('id', id)
    if (e) { setError(e.message); return }
    fetch()
  }

  return (
    <div className="settings-section">
      <div className="settings-section__header">
        <h3 className="settings-section__title">Promo Codes</h3>
        <button className="btn btn--primary" onClick={() => setShowForm(true)}>+ Add Promo Code</button>
      </div>
      {error && <p className="settings-error">{error}</p>}
      {loading ? <p className="settings-loading">Loading...</p> : (
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead><tr><th>Code</th><th>Type</th><th>Value</th><th>Uses</th><th>Expires</th><th>Active</th><th>Actions</th></tr></thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id}>
                  <td className="settings-table__name">{p.code}</td>
                  <td>{p.discount_type}</td>
                  <td>{p.discount_type === 'percentage' ? `${p.discount_value}%` : `₦${p.discount_value.toLocaleString()}`}</td>
                  <td>{p.use_count}{p.max_uses ? `/${p.max_uses}` : ''}</td>
                  <td>{p.expires_at ? new Date(p.expires_at).toLocaleDateString() : 'Never'}</td>
                  <td>{p.is_active ? 'Yes' : 'No'}</td>
                  <td className="settings-table__actions">
                    <button className="btn btn--sm" onClick={() => handleToggle(p)}>{p.is_active ? 'Disable' : 'Enable'}</button>
                    <button className="btn btn--sm btn--danger" onClick={() => handleDelete(p.id)}>Delete</button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={7} className="settings-table__empty">No promo codes yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {showForm && <PromoForm onSave={handleSave} onCancel={() => setShowForm(false)} />}
    </div>
  )
}

function PromoForm({ onSave, onCancel }: { onSave: (d: Partial<PromoCode>) => void; onCancel: () => void }) {
  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')
  const [discountType, setDiscountType] = useState<'percentage' | 'flat'>('percentage')
  const [discountValue, setDiscountValue] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [expiresAt, setExpiresAt] = useState('')

  return (
    <div className="settings-modal-overlay" onClick={onCancel}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <h4 className="settings-modal__title">Add Promo Code</h4>
        <div className="settings-form">
          <label className="settings-form__label">Code<input className="settings-form__input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="SAVE10" /></label>
          <label className="settings-form__label">Description<input className="settings-form__input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="10% off" /></label>
          <label className="settings-form__label">Discount Type
            <select className="settings-form__input" value={discountType} onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'flat')}>
              <option value="percentage">Percentage</option>
              <option value="flat">Flat Amount</option>
            </select>
          </label>
          <label className="settings-form__label">{discountType === 'percentage' ? 'Percentage (%)' : 'Amount (₦)'}<input className="settings-form__input" type="number" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} /></label>
          <label className="settings-form__label">Max Uses (blank = unlimited)<input className="settings-form__input" type="number" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} /></label>
          <label className="settings-form__label">Expiry Date (blank = never)<input className="settings-form__input" type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></label>
        </div>
        <div className="settings-modal__actions">
          <button className="btn" onClick={onCancel}>Cancel</button>
          <button className="btn btn--primary" onClick={() => onSave({ code: code.toUpperCase(), description: description || null, discount_type: discountType, discount_value: parseFloat(discountValue) || 0, max_uses: maxUses ? parseInt(maxUses) : null, expires_at: expiresAt ? new Date(expiresAt).toISOString() : null, is_active: true })} disabled={!code.trim() || !discountValue}>Save</button>
        </div>
      </div>
    </div>
  )
}

function AppConfigManager() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    (async () => {
      const { data, error: e } = await supabase.from('app_settings').select('*').eq('id', 1).maybeSingle()
      if (e) { setError(e.message); setLoading(false); return }
      setSettings(data as AppSettings)
      setLoading(false)
    })()
  }, [])

  const handleSave = async () => {
    if (!settings) return
    setSaving(true); setError(null); setSaved(false)
    const { error: e } = await supabase.from('app_settings').update({
      tax_rate: settings.tax_rate,
      quote_expiry_days: settings.quote_expiry_days,
      service_charge: settings.service_charge,
      currency: settings.currency,
    }).eq('id', 1)
    setSaving(false)
    if (e) { setError(e.message); return }
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  if (loading) return <p className="settings-loading">Loading...</p>
  if (!settings) return <p className="settings-error">Could not load settings.</p>

  return (
    <div className="settings-section">
      <div className="settings-section__header">
        <h3 className="settings-section__title">Tax & Expiry Configuration</h3>
      </div>
      {error && <p className="settings-error">{error}</p>}
      {saved && <p className="settings-success">Settings saved successfully.</p>}
      <div className="settings-config">
        <label className="settings-form__label">Tax Rate (%)<input className="settings-form__input" type="number" step="0.01" value={settings.tax_rate} onChange={(e) => setSettings({ ...settings, tax_rate: parseFloat(e.target.value) || 0 })} /></label>
        <label className="settings-form__label">Quote Expiry (days)<input className="settings-form__input" type="number" value={settings.quote_expiry_days} onChange={(e) => setSettings({ ...settings, quote_expiry_days: parseInt(e.target.value) || 7 })} /></label>
        <label className="settings-form__label">Default Service Charge (₦)<input className="settings-form__input" type="number" value={settings.service_charge} onChange={(e) => setSettings({ ...settings, service_charge: parseFloat(e.target.value) || 0 })} /></label>
        <label className="settings-form__label">Currency
          <select className="settings-form__input" value={settings.currency} onChange={(e) => setSettings({ ...settings, currency: e.target.value })}>
            <option value="NGN">NGN (₦)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </select>
        </label>
      </div>
      <button className="btn btn--primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Settings'}</button>
    </div>
  )
}
